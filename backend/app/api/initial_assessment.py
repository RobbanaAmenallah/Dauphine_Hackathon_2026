"""Initial educational assessment v2 — « Le monde des découvertes ».

Flow: parent questionnaire → calibration → comfort choice → adaptive missions (6 worlds)
→ completion → Individual Learning Profile (baseline + current) → reports (FR/AR, parent/teacher).

Security: parent-only writes (supervised play on the parent's device); expected responses never
leave the server; reports are stored privately and only streamed through authenticated endpoints;
teachers only see the teacher summary, and only when the parent authorised it.
"""
from __future__ import annotations

import random
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field

from app.db import DB, UniqueViolation, get_db, now_iso
from app.i18n import Lang, get_lang
from app.integrations.ai_client import AIService, AIServiceError, get_ai_service
from app.integrations.contracts import RecommendationRequest
from app.security.auth import CurrentUser, get_current_user
from app.security.authz import assert_child_access, audit, is_parent_of, is_teacher_of, not_found
from app.services.assessment import bank, engine
from app.services.assessment.profile import build_profile
from app.services.assessment.report import render_report_html, report_pdf_bytes

router = APIRouter(prefix="/api/initial-assessment", tags=["initial assessment v2"])

FEEDBACK = {
    "correct": bank.L("Bravo, tu as découvert quelque chose de nouveau !", "أحسنت! لقد اكتشفت شيئًا جديدًا."),
    "incorrect": bank.L("Chaque tentative nous aide à apprendre. Essayons une autre manière.", "نتعلّم شيئًا جديدًا مع كلّ محاولة. لنجرّب طريقة أخرى."),
    "skipped": bank.L("Pas de souci. Tu peux prendre ton temps.", "لا بأس. خذ وقتك، لا داعي للعجلة."),
    "adult": bank.L("Merci ! On continue l'aventure ensemble.", "شكرًا! نواصل المغامرة معًا."),
    "done": bank.L("Mission terminée, bravo pour ta participation !", "انتهت المهمّة، أحسنت المشاركة!"),
}
DEFAULT_SECTIONS = ("context", "strengths", "objectives", "accommodations", "representations", "assistance", "classroom")
ACCESSIBILITY_CODES = {"larger_text", "short_instructions", "audio_instructions", "visual_examples", "reduced_distractions",
                       "reduced_animations", "extra_time", "alternative_interaction", "pointer_help", "hearing_accommodation",
                       "visual_accommodation", "breaks"}


# ------------------------------------------------------------------ models

class QuestionnaireBody(BaseModel):
    current_step: int = Field(default=1, ge=1, le=7)
    completed: bool = False
    answers: dict = Field(default_factory=dict)


class StartBody(BaseModel):
    child_id: str
    content_language: Literal["fr", "ar"] | None = None
    display_mode: Literal["adventure", "calm"] | None = None


class CalibrationBody(BaseModel):
    interaction_mode: Literal["tap", "drag", "keyboard", "adult_assisted"] = "tap"
    checks: dict = Field(default_factory=dict)        # {large_button, next_screen, select_object, audio_heard, language_ok}
    needs_adult_help: bool = False


class ComfortBody(BaseModel):
    display_mode: Literal["adventure", "calm"] | None = None
    chosen_screen: Literal["adventure", "calm"] | None = None
    wants_audio: bool | None = None
    larger_text: bool | None = None
    reduced_motion: bool | None = None


class NextBody(BaseModel):
    requested_world: str | None = None
    requested_game: str | None = None
    continue_after_break: bool = False


class ObservationBody(BaseModel):
    activity_id: str
    answer: dict | None = None
    outcome: Literal["answered", "skipped", "not_completed", "not_applicable"] = "answered"
    assistance_level: Literal["none", "clarification", "hint", "substantial", "adult_answer"] = "none"
    attempts: int = Field(default=1, ge=1, le=30)
    instruction_replays: int = Field(default=0, ge=0, le=50)
    interaction_method: str = Field(default="tap", max_length=30)
    response_ms: int | None = Field(default=None, ge=0, le=60 * 60 * 1000)
    parent_observation: str | None = Field(default=None, max_length=800)
    text_revealed: bool = False
    idempotency_key: str = Field(min_length=6, max_length=120)


class CompleteBody(BaseModel):
    parent_observation: str | None = Field(default=None, max_length=1500)


class ReportBody(BaseModel):
    report_type: Literal["parent_full", "teacher_summary"] = "parent_full"
    language: Literal["fr", "ar"] = "fr"


class SharingBody(BaseModel):
    share_teacher_summary: bool
    sections: list[Literal["context", "strengths", "objectives", "accommodations", "representations", "assistance", "classroom"]] | None = None


class RecoEdit(BaseModel):
    code: str
    audience: Literal["home", "school"]
    text: str | None = Field(default=None, max_length=400)
    status: Literal["accepted", "edited", "dismissed"] = "accepted"


class ProfileReviewBody(BaseModel):
    edits: list[RecoEdit] = Field(default_factory=list)
    validate_profile: bool = True


# ------------------------------------------------------------------ helpers

def _one(db: DB, table: str, **eq) -> dict | None:
    q = db.table(table).select("*")
    for k, v in eq.items():
        q = q.eq(k, v)
    res = q.maybe_single().execute()
    return res.data if res else None


def _questionnaire(db: DB, child_id: str) -> dict:
    row = _one(db, "parent_questionnaire_responses", child_id=child_id)
    return (row or {}).get("answers") or {}


def _prefs(db: DB, child_id: str) -> dict:
    return _one(db, "accessibility_preferences", child_id=child_id) or {}


def _observations(db: DB, session_id: str) -> list[dict]:
    return db.table("assessment_observations").select("*").eq("session_id", session_id).order("created_at").execute().data


def _session_or_404(db: DB, user: CurrentUser, session_id: str, *, parent_only: bool = True) -> tuple[dict, dict]:
    s = _one(db, "assessment_sessions", id=session_id)
    if not s or s.get("engine_version") != "v2":
        raise not_found("Session d'évaluation")
    child = assert_child_access(db, user, s["child_id"], parent_only=parent_only)
    return s, child


def _public_activity(cur: dict | None) -> dict | None:
    if not cur:
        return None
    return {k: cur[k] for k in ("activity_id", "mission_id", "world", "game", "difficulty", "format", "public", "served_at")} | {
        "objective": cur["meta"]["objective"], "reason_code": cur["decision"]["reason_code"], "optional": cur["decision"].get("optional", False)}


def _public_observation(o: dict) -> dict:
    return {k: v for k, v in o.items() if k not in ("expected_response",)}


def _state(db: DB, s: dict) -> dict:
    obs = _observations(db, s["id"])
    q = _questionnaire(db, s["child_id"])
    session_public = {k: v for k, v in s.items() if k not in ("current_activity",)}
    return {"session": session_public, "current_activity": _public_activity(s.get("current_activity")),
            "observations": [_public_observation(o) for o in obs],
            "worlds": engine.world_progress(obs, q),
            "plan": [{"world": w, "game": g} for w, g in engine.plan_games(q)],
            "world_meta": [{"id": w["id"], "title": w["title"], "objective": w["objective"], "domain": w["domain"]} for w in bank.WORLDS],
            "stars": sum(1 for o in obs if o["completion_status"] not in ("not_assessed", "not_applicable"))}


def _status(outcome: str, assistance: str, replays: int, text_revealed: bool) -> str:
    if outcome == "skipped":
        return "skipped"
    if outcome == "not_completed":
        return "not_completed"
    if outcome == "not_applicable":
        return "not_applicable"
    if assistance == "adult_answer":
        return "answer_supplied_by_adult"
    if assistance == "substantial":
        return "completed_with_substantial_assistance"
    if assistance == "hint":
        return "completed_with_hint"
    if assistance == "clarification" or replays >= 2 or text_revealed:
        return "completed_after_clarification"
    return "completed_independently"


def _ctx(child: dict, s: dict, q: dict, prefs: dict) -> dict:
    strengths = q.get("strengths") or {}
    interests = list((strengths.get("interests") or [])) + list(child.get("interests") or [])
    used = set((s.get("settings") or {}).get("used_items") or [])
    return {"lang": (s.get("settings") or {}).get("content_language") or child.get("preferred_language", "fr"),
            "age": child.get("age"), "band": bank.age_band(child.get("age")), "interests": interests, "used": used,
            "audio_ok": engine.audio_available(q, prefs)}


# ------------------------------------------------------------------ questionnaire

@router.get("/children/{child_id}/questionnaire")
def get_questionnaire(child_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    child = assert_child_access(db, user, child_id, parent_only=True)
    row = _one(db, "parent_questionnaire_responses", child_id=child_id)
    return {"child": {k: child.get(k) for k in ("id", "pseudonym", "age", "grade", "preferred_language", "interests")},
            "questionnaire": row or {"current_step": 1, "completed": False, "answers": {}}}


@router.put("/children/{child_id}/questionnaire")
def save_questionnaire(child_id: str, body: QuestionnaireBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    child = assert_child_access(db, user, child_id, parent_only=True)
    ans = body.answers or {}
    existing = _one(db, "parent_questionnaire_responses", child_id=child_id)
    payload = {"child_id": child_id, "author_id": user.id, "current_step": body.current_step, "completed": body.completed,
               "answers": ans, "updated_at": now_iso()}
    if existing:
        row = db.table("parent_questionnaire_responses").update(payload).eq("id", existing["id"]).execute().data[0]
    else:
        row = db.table("parent_questionnaire_responses").insert(payload).execute().data[0]

    # Keep the existing child entities in sync (consumed by the Adaptive Engine and the rest of the platform).
    ctx = ans.get("context") or {}
    st = ans.get("strengths") or {}
    patch: dict = {}
    for k in ("pseudonym", "grade"):
        if ctx.get(k):
            patch[k] = str(ctx[k])[:40 if k == "pseudonym" else 80]
    if isinstance(ctx.get("age"), int) and 4 <= ctx["age"] <= 16:
        patch["age"] = ctx["age"]
    if ctx.get("preferred_language") in ("fr", "ar"):
        patch["preferred_language"] = ctx["preferred_language"]
    if st.get("interests"):
        patch["interests"] = [str(x)[:40] for x in st["interests"]][:12]
    if st.get("favorite_activities"):
        patch["favorite_activities"] = [str(x)[:40] for x in st["favorite_activities"]][:12]
    if patch:
        db.table("children").update(patch).eq("id", child_id).execute()
    edu = {"child_id": child_id, "existing_accommodations": [str(x)[:60] for x in ctx.get("existing_accommodations") or []][:12],
           "specialist_recommendations": (ctx.get("specialist_recommendations") or "")[:1500] or None,
           "observed_difficulties": (ans.get("difficulty_note") or "")[:1500] or None, "updated_at": now_iso()}
    db.table("child_educational_context").upsert(edu, on_conflict="child_id").execute()
    if ctx.get("diagnosis"):
        # Parent-only table: never sent to AI, never printed, never shared with teachers.
        db.table("child_medical_info").upsert({"child_id": child_id, "disclosed_condition": str(ctx["diagnosis"])[:120], "updated_at": now_iso()},
                                              on_conflict="child_id").execute()
    acc = [a for a in (ans.get("accessibility") or []) if a in ACCESSIBILITY_CODES]
    if acc:
        p = _prefs(db, child_id)
        upd = {"child_id": child_id, "required_accommodations": sorted(set((p.get("required_accommodations") or []) + acc))}
        if "larger_text" in acc:
            upd["text_scale"] = max(float(p.get("text_scale") or 1.0), 1.2)
        if "audio_instructions" in acc:
            upd["audio_enabled"] = True
        if "reduced_animations" in acc:
            upd["reduced_motion"] = True
        if "reduced_distractions" in acc:
            upd["quiet_mode"] = bool(p.get("quiet_mode", False))
        db.table("accessibility_preferences").upsert({**p, **upd}, on_conflict="child_id").execute()
    audit(db, user.id, "questionnaire.saved", "children", child["id"], {"step": body.current_step, "completed": body.completed})
    return {"questionnaire": row}


# ------------------------------------------------------------------ sessions

@router.post("/sessions", status_code=status.HTTP_201_CREATED)
def start_or_resume(body: StartBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    child = assert_child_access(db, user, body.child_id, parent_only=True)
    existing = (db.table("assessment_sessions").select("*").eq("child_id", child["id"]).eq("engine_version", "v2")
                .in_("status", ["in_progress", "paused"]).order("started_at", desc=True).limit(1).execute().data)
    if existing:
        s = existing[0]
        patch = {"status": "in_progress", "paused_at": None}
        if body.display_mode:
            patch["display_mode"] = body.display_mode
        s = db.table("assessment_sessions").update(patch).eq("id", s["id"]).execute().data[0]
        return {**_state(db, s), "resumed": True}
    prefs = _prefs(db, child["id"])
    lang = body.content_language or child.get("preferred_language", "fr")
    s = db.table("assessment_sessions").insert({
        "child_id": child["id"], "started_by": user.id, "concept_id": "fraction_meaning",
        "status": "in_progress", "item_order": [], "current_index": 0, "engine_version": "v2", "started_at": now_iso(),
        "display_mode": body.display_mode or ("calm" if prefs.get("quiet_mode") or prefs.get("reduced_motion") else "adventure"),
        "interaction_mode": "tap", "calibration": {}, "comfort_preferences": {}, "current_activity": None, "decision_log": [],
        "active_seconds": 0, "settings": {"content_language": lang, "seed": random.randrange(10**9), "used_items": []},
    }).execute().data[0]
    audit(db, user.id, "assessment_v2.started", "assessment_sessions", s["id"])
    return {**_state(db, s), "resumed": False}


@router.get("/sessions/{session_id}")
def get_state(session_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    s, _ = _session_or_404(db, user, session_id)
    return _state(db, s)


@router.get("/children/{child_id}/sessions/latest")
def latest_session(child_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    assert_child_access(db, user, child_id, parent_only=True)
    rows = (db.table("assessment_sessions").select("*").eq("child_id", child_id).eq("engine_version", "v2")
            .order("started_at", desc=True).limit(1).execute().data)
    return _state(db, rows[0]) if rows else {"session": None}


@router.post("/sessions/{session_id}/calibration")
def calibration(session_id: str, body: CalibrationBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    s, _ = _session_or_404(db, user, session_id)
    mode = "adult_assisted" if body.needs_adult_help else body.interaction_mode
    s = db.table("assessment_sessions").update({"interaction_mode": mode, "calibration": {**body.checks, "needs_adult_help": body.needs_adult_help,
                                                                                          "recorded_at": now_iso(), "scored": False}}).eq("id", s["id"]).execute().data[0]
    return _state(db, s)


@router.post("/sessions/{session_id}/comfort")
def comfort(session_id: str, body: ComfortBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    s, child = _session_or_404(db, user, session_id)
    cp = {**(s.get("comfort_preferences") or {}), **body.model_dump(exclude_none=True)}
    patch = {"comfort_preferences": cp}
    if body.display_mode or body.chosen_screen:
        patch["display_mode"] = body.display_mode or body.chosen_screen
    s = db.table("assessment_sessions").update(patch).eq("id", s["id"]).execute().data[0]
    p = _prefs(db, child["id"])
    up = {"child_id": child["id"]}
    if body.larger_text is not None:
        up["text_scale"] = 1.25 if body.larger_text else float(p.get("text_scale") or 1.0)
    if body.reduced_motion is not None:
        up["reduced_motion"] = body.reduced_motion or bool(p.get("reduced_motion"))
    if body.wants_audio:
        up["audio_enabled"] = True
    if len(up) > 1:
        db.table("accessibility_preferences").upsert({**p, **up}, on_conflict="child_id").execute()
    return _state(db, s)


@router.post("/sessions/{session_id}/next")
def next_activity(session_id: str, body: NextBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    s, child = _session_or_404(db, user, session_id)
    if s["status"] == "completed":
        raise HTTPException(status.HTTP_409_CONFLICT, detail={"code": "session_completed", "message": "Session terminée."})
    if s["status"] == "paused":
        s = db.table("assessment_sessions").update({"status": "in_progress", "paused_at": None}).eq("id", s["id"]).execute().data[0]
    if s.get("current_activity") and not body.requested_game:
        return {"decision": s["current_activity"]["decision"], "activity": _public_activity(s["current_activity"]), "resumed_activity": True}

    obs = _observations(db, s["id"])
    q = _questionnaire(db, child["id"])
    prefs = _prefs(db, child["id"])
    requested = None
    if body.requested_game:
        meta = bank.GAME_META.get(body.requested_game)
        if not meta:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, detail={"code": "unknown_game", "message": "Mission inconnue."})
        requested = (meta["world"], body.requested_game)
    d = engine.decide_next(obs=obs, questionnaire=q, prefs=prefs, age=child.get("age"), active_seconds=int(s.get("active_seconds") or 0),
                           requested=requested, continue_after_break=body.continue_after_break)
    log = list(s.get("decision_log") or []) + [{**d.to_dict(), "at": now_iso(), "observations_before": len(obs)}]
    if d.action != "present":
        db.table("assessment_sessions").update({"decision_log": log}).eq("id", s["id"]).execute()
        return {"decision": d.to_dict(), "activity": None}

    ctx = _ctx(child, s, q, prefs)
    seed = int((s.get("settings") or {}).get("seed") or 0) + len(log) * 7919
    gen = bank.generate(d.game, d.difficulty or 1, ctx, random.Random(seed), fmt=d.format)
    activity_id = f"act_{uuid.uuid4().hex[:12]}"
    cur = {"activity_id": activity_id, "mission_id": f"{d.world}.{d.game}", "world": d.world, "game": d.game,
           "difficulty": gen["meta"]["difficulty"], "format": gen["meta"]["format"], "public": gen["public"], "expected": gen["expected"],
           "meta": gen["meta"], "decision": d.to_dict(), "served_at": now_iso()}
    settings = {**(s.get("settings") or {}), "used_items": sorted(ctx["used"])}
    db.table("assessment_sessions").update({"current_activity": cur, "decision_log": log, "settings": settings}).eq("id", s["id"]).execute()
    return {"decision": d.to_dict(), "activity": _public_activity(cur)}


@router.post("/sessions/{session_id}/observations")
def submit_observation(session_id: str, body: ObservationBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db),
                       lang: Lang = Depends(get_lang)):
    s, child = _session_or_404(db, user, session_id)
    dup = _one(db, "assessment_observations", idempotency_key=body.idempotency_key)
    if dup:
        return {"observation": _public_observation(dup), "duplicate": True, "feedback": None}
    cur = s.get("current_activity")
    if not cur or cur["activity_id"] != body.activity_id:
        raise HTTPException(status.HTTP_409_CONFLICT, detail={"code": "activity_mismatch", "message": "Cette activité n'est plus active."})
    content_lang = (s.get("settings") or {}).get("content_language") or "fr"

    completion = _status(body.outcome, body.assistance_level, body.instruction_replays, body.text_revealed)
    is_correct, details = (None, {})
    if body.outcome == "answered":
        is_correct, details = bank.evaluate(cur["game"], cur["expected"], body.answer)
        if is_correct is None:
            completion = "not_completed"
    q = _questionnaire(db, child["id"])
    prefs = _prefs(db, child["id"])
    applied = sorted(set(prefs.get("required_accommodations") or []) | {a for a in (q.get("accessibility") or [])}
                     | ({"calm_mode"} if s.get("display_mode") == "calm" else set()))
    row = {
        "session_id": s["id"], "child_id": child["id"], "world_id": cur["world"], "mission_id": cur["mission_id"],
        "activity_id": cur["activity_id"], "activity_type": cur["game"], "educational_domain": cur["meta"]["domain"],
        "learning_objective": cur["meta"]["objective"]["fr"], "presentation_format": cur["format"], "difficulty": cur["difficulty"],
        "child_response": body.answer, "expected_response": cur["expected"], "is_correct": is_correct, "attempts": body.attempts,
        "instruction_replays": body.instruction_replays, "assistance_level": body.assistance_level,
        "interaction_method": body.interaction_method or s.get("interaction_mode") or "tap", "applied_accommodations": applied,
        "parent_observation": body.parent_observation, "completion_status": completion, "response_ms": body.response_ms,
        "details": {**details, "reason_code": cur["decision"]["reason_code"], "concept_id": cur["meta"].get("concept_id"),
                    "representation": cur["meta"].get("representation"), "meta": {k: v for k, v in cur["meta"].items() if k != "objective"},
                    "text_revealed": body.text_revealed, "content_language": content_lang},
        "idempotency_key": body.idempotency_key,
    }
    try:
        saved = db.table("assessment_observations").insert(row).execute().data[0]
    except UniqueViolation:
        saved = _one(db, "assessment_observations", idempotency_key=body.idempotency_key)
        return {"observation": _public_observation(saved), "duplicate": True, "feedback": None}
    spent = min(int((body.response_ms or 0) / 1000), 600)
    db.table("assessment_sessions").update({"current_activity": None, "active_seconds": int(s.get("active_seconds") or 0) + spent}).eq("id", s["id"]).execute()
    if body.parent_observation:
        db.table("parent_teacher_observations").insert({"child_id": child["id"], "author_id": user.id, "author_role": "parent",
                                                        "content": body.parent_observation, "context": "initial_assessment",
                                                        "concept_id": row["details"].get("concept_id") if cur["world"] == "treasure" else None,
                                                        "shared": False}).execute()
    # Child feedback is accurate and never reveals the expected answer.
    code = ("skipped" if completion in ("skipped", "not_completed", "not_applicable") else "adult" if completion == "answer_supplied_by_adult"
            else "done" if is_correct is None else "correct" if is_correct else "incorrect")
    return {"observation": _public_observation(saved), "duplicate": False,
            "feedback": {"code": code, "text": FEEDBACK[code][content_lang], "text_ui": FEEDBACK[code][lang]}}


@router.post("/sessions/{session_id}/pause")
def pause(session_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    s, _ = _session_or_404(db, user, session_id)
    s = db.table("assessment_sessions").update({"status": "paused", "paused_at": now_iso()}).eq("id", s["id"]).execute().data[0]
    return _state(db, s)


@router.post("/sessions/{session_id}/resume")
def resume(session_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    s, _ = _session_or_404(db, user, session_id)
    if s["status"] == "completed":
        return _state(db, s)
    s = db.table("assessment_sessions").update({"status": "in_progress", "paused_at": None}).eq("id", s["id"]).execute().data[0]
    return _state(db, s)


# ------------------------------------------------------------------ completion & profile

def _latest(db: DB, child_id: str, kind: str) -> dict | None:
    rows = (db.table("individual_learning_profiles").select("*").eq("child_id", child_id).eq("kind", kind)
            .order("version", desc=True).limit(1).execute().data)
    return rows[0] if rows else None


def _ai_enrich(ai: AIService, db: DB, child: dict, profile: dict, obs: list[dict]) -> tuple[dict | None, dict | None]:
    """Pseudonymised, structured, educational data only (no name, no diagnosis, no free text from the parent)."""
    from app.services.assessment.profile import FORMAT_LABELS, GAME_LABELS, STATUS_LABELS

    out, err = {}, None
    for lg in ("fr", "ar"):
        structured = [{"id": o["id"], "content": (
            f"{GAME_LABELS[o['activity_type']][lg]}"
            + (f" ({FORMAT_LABELS[o['presentation_format']][lg]})" if o["presentation_format"] in FORMAT_LABELS else "")
            + f" — {STATUS_LABELS[o['completion_status']][lg]}")} for o in obs]
        try:
            res = ai.summarize_observations(child["id"], structured, lg)
            out[lg] = res.summary + (f" — {res.suggested_action}" if res.suggested_action else "")
            out["provenance"] = res.provenance
        except AIServiceError as e:
            err = {"code": e.code, "message": e.message}
        except Exception as e:  # noqa: BLE001 - AI must never block the report
            err = {"code": "ai_unavailable", "message": str(e)[:200]}
    return (out if out.get("fr") or out.get("ar") else None), err


def _save_profiles(db: DB, child: dict, s: dict, obs: list[dict], ai: AIService | None) -> tuple[dict, dict, dict | None]:
    q = _questionnaire(db, child["id"])
    prefs = _prefs(db, child["id"])
    baseline = _one(db, "individual_learning_profiles", session_id=s["id"], kind="initial_baseline")
    ai_err = None
    if not baseline:
        prof = build_profile(child=child, session=s, obs=obs, questionnaire=q, prefs=prefs, kind="initial_baseline", version=1)
        if ai is not None:
            summary, ai_err = _ai_enrich(ai, db, child, prof, obs)
            prof["ai_summary"] = summary
        baseline = db.table("individual_learning_profiles").insert({
            "child_id": child["id"], "session_id": s["id"], "kind": "initial_baseline", "version": 1, "profile": prof,
            "generated_by": "deterministic+ai" if prof.get("ai_summary") else "deterministic"}).execute().data[0]
    current = refresh_current_profile(db, child["id"])
    return baseline, current, ai_err


def refresh_current_profile(db: DB, child_id: str) -> dict | None:
    """Current profile = latest baseline evidence + confirmed homework attempts since then. Baseline is never modified."""
    child = _one(db, "children", id=child_id)
    rows = (db.table("individual_learning_profiles").select("*").eq("child_id", child_id).eq("kind", "initial_baseline")
            .order("created_at", desc=True).limit(1).execute().data)
    if not child or not rows:
        return None
    base = rows[0]
    s = _one(db, "assessment_sessions", id=base["session_id"]) if base.get("session_id") else None
    obs = _observations(db, base["session_id"]) if base.get("session_id") else []
    since = base.get("created_at") or ""
    attempts = [a for a in db.table("exercise_attempts").select("*").eq("child_id", child_id).order("created_at").execute().data
                if (a.get("created_at") or "") >= since]
    prev = _latest(db, child_id, "current")
    version = (prev["version"] + 1) if prev else 1
    prof = build_profile(child=child, session=s, obs=obs, questionnaire=_questionnaire(db, child_id), prefs=_prefs(db, child_id),
                         attempts=attempts, kind="current", version=version)
    prof["baseline_profile_id"] = base["id"]
    prof["homework_observations"] = len(attempts)
    prof["ai_summary"] = (base.get("profile") or {}).get("ai_summary")
    if prev and (prev.get("profile") or {}).get("review"):
        prof["review"] = prev["profile"]["review"]
        _apply_review(prof)
    row = db.table("individual_learning_profiles").insert({"child_id": child_id, "session_id": base.get("session_id"), "kind": "current",
                                                           "version": version, "profile": prof, "generated_by": "deterministic"}).execute().data[0]
    db.table("children").update({"profile_version": int(child.get("profile_version") or 1) + 1}).eq("id", child_id).execute()
    return row


def _apply_review(prof: dict) -> None:
    edits = {(e["audience"], e["code"]): e for e in (prof.get("review") or {}).get("edits", [])}
    for aud in ("home", "school"):
        kept = []
        for rco in prof["recommendations"][aud]:
            e = edits.get((aud, rco["code"]))
            if e and e["status"] == "dismissed":
                continue
            if e and e["status"] == "edited" and e.get("text"):
                rco = {**rco, "text": {"fr": e["text"], "ar": e["text"]}, "edited_by": e.get("by_role", "parent")}
            kept.append(rco)
        prof["recommendations"][aud] = kept


@router.post("/sessions/{session_id}/complete")
def complete(session_id: str, body: CompleteBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db),
             ai: AIService = Depends(get_ai_service), lang: Lang = Depends(get_lang)):
    s, child = _session_or_404(db, user, session_id)
    if s["status"] != "completed":
        s = db.table("assessment_sessions").update({"status": "completed", "completed_at": now_iso(), "current_activity": None,
                                                    "parent_observation": body.parent_observation}).eq("id", s["id"]).execute().data[0]
        db.table("children").update({"onboarding_completed": True, "onboarding_step": 5}).eq("id", child["id"]).execute()
        if body.parent_observation:
            db.table("parent_teacher_observations").insert({"child_id": child["id"], "author_id": user.id, "author_role": "parent",
                                                            "content": body.parent_observation, "context": "initial_assessment", "shared": False}).execute()
    obs = _observations(db, s["id"])
    baseline, current, ai_err = _save_profiles(db, child, s, obs, ai)

    # Existing Adaptive Engine contract: assessment-completed recommendation (labelled, explainable, reviewable).
    rec_row, rec_err = None, None
    treasure = [o for o in obs if o["world_id"] == "treasure" and engine.is_valid(o)]
    try:
        from app.services.generation_service import child_context
        rec = ai.recommend(RecommendationRequest(
            child=child_context(db, child), trigger="assessment_completed",
            assessment_observations=[{"id": o["id"], "outcome": "correct" if engine.is_independent_success(o) else "incorrect",
                                      "representation": (o.get("details") or {}).get("representation") or "accessible_text",
                                      "concept_id": (o.get("details") or {}).get("concept_id"), "difficulty": o["difficulty"],
                                      "assistance": o["completion_status"]} for o in treasure],
            current_concept_id=child.get("current_objective_concept_id") or "fraction_of_quantity", output_language=lang))
        rec_row = db.table("educational_recommendations").insert({
            "child_id": child["id"], "action": rec.action, "target_concept_id": rec.target_concept_id, "representation": rec.representation,
            "difficulty": rec.difficulty, "supporting_observations": [o.model_dump() for o in rec.supporting_observations],
            "explanation": rec.explanation, "requires_teacher_review": rec.requires_teacher_review, "status": "proposed",
            "provenance": rec.provenance, "contract_version": rec.contract_version, "language": lang}).execute().data[0]
    except AIServiceError as e:
        rec_err = {"code": e.code, "message": e.message}
    except Exception as e:  # noqa: BLE001
        rec_err = {"code": "ai_unavailable", "message": str(e)[:200]}
    audit(db, user.id, "assessment_v2.completed", "assessment_sessions", s["id"], {"observations": len(obs)})
    return {"session": {k: v for k, v in s.items() if k != "current_activity"}, "baseline": baseline, "current": current,
            "recommendation": rec_row, "ai_error": ai_err or rec_err}


@router.get("/children/{child_id}/learning-profile")
def get_learning_profile(child_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    assert_child_access(db, user, child_id, parent_only=True)
    base = (db.table("individual_learning_profiles").select("*").eq("child_id", child_id).eq("kind", "initial_baseline")
            .order("created_at", desc=True).limit(1).execute().data)
    cur = _latest(db, child_id, "current")
    versions = [{"id": r["id"], "kind": r["kind"], "version": r["version"], "created_at": r["created_at"]}
                for r in db.table("individual_learning_profiles").select("*").eq("child_id", child_id).order("created_at").execute().data]
    reports = db.table("assessment_reports").select("*").eq("child_id", child_id).order("created_at", desc=True).execute().data
    sharing = _one(db, "report_sharing_permissions", child_id=child_id) or {"share_teacher_summary": False}
    sharing = {**sharing, "sections": sharing.get("sections") or list(DEFAULT_SECTIONS)}
    return {"baseline": base[0] if base else None, "current": cur, "versions": versions,
            "reports": [{k: v for k, v in rp.items() if k != "storage_path"} for rp in reports], "sharing": sharing}


@router.post("/children/{child_id}/learning-profile/review")
def review_profile(child_id: str, body: ProfileReviewBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    """Parent (or connected teacher for school recommendations) reviews and modifies suggestions."""
    child = assert_child_access(db, user, child_id)
    if user.role == "teacher" and any(e.audience != "school" for e in body.edits):
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail={"code": "forbidden", "message": "Action non autorisée."})
    cur = _latest(db, child_id, "current")
    if not cur:
        raise not_found("Profil")
    prof = cur["profile"]
    review = prof.get("review") or {"edits": []}
    review["edits"] = [e for e in review["edits"] if (e["audience"], e["code"]) not in {(x.audience, x.code) for x in body.edits}] + [
        {**e.model_dump(), "by_role": user.role, "at": now_iso()} for e in body.edits]
    if body.validate_profile and user.role == "parent":
        review["parent_validated_at"] = now_iso()
    prof["review"] = review
    _apply_review(prof)
    row = db.table("individual_learning_profiles").insert({"child_id": child_id, "session_id": cur.get("session_id"), "kind": "current",
                                                           "version": cur["version"] + 1, "profile": prof, "generated_by": "deterministic",
                                                           "parent_validated_at": review.get("parent_validated_at")}).execute().data[0]
    audit(db, user.id, "learning_profile.reviewed", "children", child["id"], {"edits": len(body.edits)})
    return {"current": row}


# ------------------------------------------------------------------ reports

def _report_profile(db: DB, child_id: str) -> dict:
    base = (db.table("individual_learning_profiles").select("*").eq("child_id", child_id).eq("kind", "initial_baseline")
            .order("created_at", desc=True).limit(1).execute().data)
    if not base:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail={"code": "no_profile", "message": "Évaluation initiale non terminée."})
    row = base[0]
    prof = dict(row["profile"])
    cur = _latest(db, child_id, "current")
    if cur and (cur["profile"].get("review") or {}).get("edits"):
        prof["review"] = cur["profile"]["review"]
        prof["recommendations"] = {k: [dict(x) for x in v] for k, v in prof["recommendations"].items()}
        _apply_review(prof)
    return {**row, "profile": prof}


@router.get("/children/{child_id}/report-preview", response_class=HTMLResponse)
def report_preview(child_id: str, report_type: Literal["parent_full", "teacher_summary"] = "parent_full", language: Literal["fr", "ar"] = "fr",
                   user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    assert_child_access(db, user, child_id, parent_only=True)
    row = _report_profile(db, child_id)
    sharing = _one(db, "report_sharing_permissions", child_id=child_id) or {}
    html = render_report_html(row["profile"], lang=language, report_type=report_type, version_label="aperçu" if language == "fr" else "معاينة",
                              generated_at=now_iso(), sections=sharing.get("sections"))
    return HTMLResponse(html, headers={"Cache-Control": "no-store", "X-Robots-Tag": "noindex"})


@router.post("/children/{child_id}/reports", status_code=status.HTTP_201_CREATED)
def generate_report(child_id: str, body: ReportBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    assert_child_access(db, user, child_id, parent_only=True)
    row = _report_profile(db, child_id)
    prev = (db.table("assessment_reports").select("*").eq("child_id", child_id).eq("report_type", body.report_type)
            .eq("language", body.language).order("version", desc=True).limit(1).execute().data)
    version = (prev[0]["version"] + 1) if prev else 1
    label = f"{'EPI' if body.report_type == 'parent_full' else 'SYN'}-{body.language.upper()}-v{version}-{now_iso()[:10]}"
    sharing = _one(db, "report_sharing_permissions", child_id=child_id) or {}
    html = render_report_html(row["profile"], lang=body.language, report_type=body.report_type, version_label=label,
                              generated_at=now_iso(), sections=sharing.get("sections"))
    try:
        pdf = report_pdf_bytes(html, lang=body.language, version_label=label)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, detail={"code": "pdf_unavailable", "message": str(e)[:200]})
    rid = str(uuid.uuid4())
    path = f"{child_id}/{rid}.pdf"
    db.storage.from_("reports").upload(path, pdf, {"content-type": "application/pdf", "upsert": "true"})
    rep = db.table("assessment_reports").insert({"id": rid, "child_id": child_id, "session_id": row.get("session_id"), "profile_id": row["id"],
                                                  "report_type": body.report_type, "language": body.language, "version": version,
                                                  "version_label": label, "storage_path": path, "pages": pdf.count(b"/Type /Page") - pdf.count(b"/Type /Pages"),
                                                  "created_by": user.id}).execute().data[0]
    audit(db, user.id, "report.generated", "assessment_reports", rid, {"type": body.report_type, "lang": body.language})
    return {k: v for k, v in rep.items() if k != "storage_path"}


@router.get("/reports/{report_id}/pdf")
def download_report(report_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    rep = _one(db, "assessment_reports", id=report_id)
    if not rep:
        raise not_found("Rapport")
    child = _one(db, "children", id=rep["child_id"])
    allowed = bool(child) and is_parent_of(db, user, child)
    if not allowed and rep["report_type"] == "teacher_summary" and is_teacher_of(db, user, rep["child_id"]):
        sharing = _one(db, "report_sharing_permissions", child_id=rep["child_id"]) or {}
        allowed = bool(sharing.get("share_teacher_summary"))
    if not allowed:
        raise not_found("Rapport")
    data = db.storage.from_("reports").download(rep["storage_path"])
    audit(db, user.id, "report.downloaded", "assessment_reports", report_id)
    fname = f"{rep['version_label']}.pdf"
    return Response(content=data, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="{fname}"', "Cache-Control": "private, no-store"})


@router.put("/children/{child_id}/report-sharing")
def set_sharing(child_id: str, body: SharingBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    assert_child_access(db, user, child_id, parent_only=True)
    existing = _one(db, "report_sharing_permissions", child_id=child_id) or {}
    row = {"child_id": child_id, "share_teacher_summary": body.share_teacher_summary, "updated_by": user.id, "updated_at": now_iso(),
           "sections": list(body.sections) if body.sections is not None else (existing.get("sections") or list(DEFAULT_SECTIONS))}
    saved = db.table("report_sharing_permissions").upsert(row, on_conflict="child_id").execute().data[0]
    audit(db, user.id, "report.sharing_updated", "children", child_id, {"share": body.share_teacher_summary})
    return saved


@router.get("/children/{child_id}/teacher-summary")
def teacher_summary(child_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    """Educational summary for a connected teacher — only what the parent authorised. Never medical/family data."""
    child = assert_child_access(db, user, child_id)
    sharing = _one(db, "report_sharing_permissions", child_id=child_id) or {}
    if user.role == "teacher" and not sharing.get("share_teacher_summary"):
        return {"shared": False}
    row = _report_profile(db, child_id)
    p = row["profile"]
    sec = set(sharing.get("sections") or DEFAULT_SECTIONS)
    reports = [{k: v for k, v in rp.items() if k != "storage_path"} for rp in db.table("assessment_reports").select("*").eq("child_id", child_id)
               .eq("report_type", "teacher_summary").order("created_at", desc=True).execute().data]
    return {"shared": True, "child": {"pseudonym": child["pseudonym"], "grade": child.get("grade")},
            "strengths": [x for x in p["strengths"] if x["source"] == "observed"] if "strengths" in sec else [],
            "objectives": p["objectives"] if "objectives" in sec else [],
            "helpful_accommodations": p["helpful_accommodations"] if "accommodations" in sec else [],
            "format_observations": [f for f in p["format_observations"] if f["source"] == "initial_assessment"] if "representations" in sec else [],
            "school_recommendations": p["recommendations"]["school"] if "classroom" in sec else [],
            "reports": reports}
