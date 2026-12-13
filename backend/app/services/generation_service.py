"""Personalized variant generation orchestration (web side).

Calls the AI service (live or labelled demo), validates the structured response at
the application boundary, persists versioned variants with provenance and cache keys,
and maps failures to retryable states. It does NOT generate content itself.
"""
from __future__ import annotations

import hashlib
import json

from app.db import DB, now_iso
from app.i18n import tr
from app.integrations.ai_client import AIService, AIServiceError
from app.integrations.contracts import AdaptedExercise, ChildContext, GenerationRequest, ObservationSummary
from app.services.profile_service import attempts_for, representation_observations


def normalize_answer(v: str | None) -> str:
    return (v or "").strip().lower().replace(" ", "").replace(",", ".").rstrip(".")


def child_context(db: DB, child: dict) -> ChildContext:
    prefs = db.table("accessibility_preferences").select("*").eq("child_id", child["id"]).maybe_single().execute()
    p = (prefs.data if prefs else None) or {}
    ctx = db.table("child_educational_context").select("*").eq("child_id", child["id"]).maybe_single().execute()
    c = (ctx.data if ctx else None) or {}
    required = list(dict.fromkeys((p.get("required_accommodations") or []) + (c.get("existing_accommodations") or [])))
    return ChildContext(
        child_ref=child["id"], grade=child.get("grade", ""), language=child.get("preferred_language", "fr"),
        required_accommodations=required,
        accessibility={k: p.get(k) for k in ("text_scale", "comfortable_spacing", "audio_enabled", "reduced_motion", "quiet_mode", "high_contrast") if k in p},
        stated_content_preferences=child.get("stated_content_preferences") or [], interests=child.get("interests") or [],
        profile_version=child.get("profile_version", 1),
        learning_profile=learning_profile_hints(db, child["id"]),
    )


def learning_profile_hints(db: DB, child_id: str) -> dict:
    """Adaptation hints from the CURRENT Individual Learning Profile (initial assessment + confirmed homework)."""
    rows = (db.table("individual_learning_profiles").select("*").eq("child_id", child_id).eq("kind", "current")
            .order("version", desc=True).limit(1).execute().data)
    if not rows:
        return {}
    p = rows[0].get("profile") or {}
    hints = dict(p.get("adaptation_hints") or {})
    hints["profile_version"] = rows[0].get("version")
    hints["objectives"] = [o.get("code") for o in p.get("objectives") or []]
    return hints


def observation_summaries(db: DB, child_id: str) -> list[ObservationSummary]:
    """Confirmed homework attempts + comparable observations from the initial assessment baseline."""
    out = [ObservationSummary(**o) for o in representation_observations(attempts_for(db, child_id))]
    rows = (db.table("individual_learning_profiles").select("*").eq("child_id", child_id).eq("kind", "initial_baseline")
            .order("created_at", desc=True).limit(1).execute().data)
    if rows:
        from app.services.assessment.profile import representation_hint_observations

        for o in representation_hint_observations(rows[0].get("profile") or {}):
            try:
                out.append(ObservationSummary(**o))
            except Exception:  # noqa: BLE001 - skip rows that do not fit the v1 contract
                continue
    return out


def cache_key(*parts) -> str:
    return hashlib.sha256(json.dumps(parts, sort_keys=True, default=str).encode()).hexdigest()[:32]


def _check(name: str, passed: bool, code: str, **params) -> dict:
    # `detail` kept in French for backward compatibility; clients translate `code` + `params`.
    return {"name": name, "passed": passed, "code": code, "params": params, "detail": tr("fr", code, **params)}


def boundary_checks(ex: AdaptedExercise, *, mode: str, concept_id: str, verified_answer: str | None, required: list[str],
                    language: str | None = None) -> list[dict]:
    checks = [_check("contract_schema", True, "chk.schema")]
    checks.append(_check("concept_match", ex.concept_id == concept_id, "chk.concept", asked=concept_id, got=ex.concept_id))
    if mode == "adaptation":
        same = normalize_answer(ex.expected_answer) == normalize_answer(verified_answer)
        checks.append(_check("verified_answer_preserved", same, "chk.answer_same") if same else
                      _check("verified_answer_preserved", False, "chk.answer_diff", got=ex.expected_answer, verified=verified_answer))
    if language:
        checks.append(_check("language_match", ex.language == language, "chk.language_ok", target=language) if ex.language == language else
                      _check("language_match", False, "chk.language_diff", asked=language, got=ex.language))
    missing = [r for r in required if r not in ex.accommodations_applied]
    checks.append(_check("required_accommodations_kept", not missing, "chk.acc_ok") if not missing else
                  _check("required_accommodations_kept", False, "chk.acc_missing", missing=", ".join(missing)))
    return checks


def run_generation(db: DB, ai: AIService, variant: dict, req: GenerationRequest, verified_answer: str | None) -> dict:
    """Execute one generation for an existing variant row and persist the outcome."""
    db.table("adapted_variants").update({"status": "generating", "error": None}).eq("id", variant["id"]).execute()
    try:
        ex = ai.generate_exercise(req)
    except AIServiceError as e:
        res = db.table("adapted_variants").update({"status": "failed", "error": f"{e.code}: {e.message}"}).eq("id", variant["id"]).execute()
        return res.data[0]
    web = boundary_checks(ex, mode=req.generation_mode, concept_id=req.concept_id, verified_answer=verified_answer,
                          required=req.child.required_accommodations, language=req.output_language)
    ai_ok = ex.validation.status == "passed"
    web_ok = all(c["passed"] for c in web)
    status = "ready" if ai_ok and web_ok else ("failed" if ex.validation.status == "failed" else "requires_review")
    provenance = "demo_fixture" if ex.validation.validated_by == "demo_fixture" or ai.mode == "demo" else "live"
    res = db.table("adapted_variants").update({
        "status": status, "representation": ex.representation, "content": ex.model_dump(mode="json"),
        "validation": {"ai_service": ex.validation.model_dump(mode="json"), "web_boundary": web,
                       "overall": "passed" if ai_ok and web_ok else "requires_review"},
        "rationale": ex.adaptation_rationale, "source_references": [r.model_dump() for r in ex.source_references],
        "provenance": provenance, "title": ex.title, "error": None,
    }).eq("id", variant["id"]).execute()
    return res.data[0]


def create_variant_row(db: DB, *, child: dict, assignment: dict | None, item: dict | None, mode: str, key: str,
                       version: int = 1, resource_id: str | None = None, recommendation_id: str | None = None) -> dict:
    return db.table("adapted_variants").insert({
        "assignment_id": assignment["id"] if assignment else None, "assignment_item_id": item["id"] if item else None,
        "resource_id": resource_id, "child_id": child["id"], "version": version, "is_current": True,
        "generation_mode": mode, "status": "pending", "profile_version": child.get("profile_version", 1),
        "cache_key": key, "recommendation_id": recommendation_id, "created_at": now_iso(),
    }).execute().data[0]


def item_payload(item: dict) -> dict:
    return {k: item.get(k) for k in ("id", "question", "instructions", "numbers", "expected_answer", "correction_explanation",
                                     "concept_id", "learning_objective", "difficulty", "source_page")}
