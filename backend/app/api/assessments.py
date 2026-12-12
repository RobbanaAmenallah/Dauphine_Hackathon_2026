"""Game-based initial assessment (supervised learning adventure).

- Expected answers are NEVER returned to the child screen.
- Order of representations is varied to reduce order/memorization effects.
- Pause, break, skip, and 'unclear' are never recorded as failures.
- Progress is persisted so the supervising adult can pause and resume later.
"""
from __future__ import annotations

import random

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.db import DB, UniqueViolation, get_db, now_iso
from app.i18n import Lang, get_lang, tr
from app.integrations.ai_client import AIService, AIServiceError, get_ai_service
from app.integrations.contracts import RecommendationRequest
from app.security.auth import CurrentUser, get_current_user
from app.security.authz import assert_child_access, audit, not_found
from app.services.generation_service import child_context
from app.services.profile_service import assessment_summary

router = APIRouter(prefix="/api/assessments", tags=["assessment game"])


class StartSessionBody(BaseModel):
    child_id: str
    concept_id: str = "fraction_meaning"
    activity_count: int = Field(default=4, ge=2, le=4)
    avatar: str | None = None


class SubmitResponseBody(BaseModel):
    item_id: str
    outcome_override: str | None = Field(default=None, pattern="^(skipped|unclear)$")
    answer: dict | None = None
    attempts: int = Field(default=1, ge=1, le=20)
    help_requested: bool = False
    instruction_replays: int = Field(default=0, ge=0, le=50)
    response_ms: int | None = Field(default=None, ge=0)
    idempotency_key: str = Field(min_length=3, max_length=120)


class CompleteSessionBody(BaseModel):
    stated_preference: str | None = Field(default=None, max_length=80)
    parent_observation: str | None = Field(default=None, max_length=1200)


def _public_item(item: dict) -> dict:
    """Strip expected_answer before sending to the child-facing view."""
    return {
        "id": item["id"],
        "concept_id": item["concept_id"],
        "mission": item["mission"],
        "representation": item["representation"],
        "response_type": item["response_type"],
        "difficulty": item["difficulty"],
        "content": item["content"],
    }


def _evaluate(item: dict, answer: dict | None) -> bool:
    if not answer:
        return False
    exp = item.get("expected_answer") or {}
    if "choice" in exp:
        return str(answer.get("choice", "")).strip().lower() == str(exp["choice"]).strip().lower()
    if "count" in exp:
        try:
            return int(answer.get("count", -1)) == int(exp["count"])
        except (TypeError, ValueError):
            return False
    if "text" in exp:
        val = str(answer.get("text", "")).strip().lower().replace(" ", "")
        return val in [str(x).strip().lower().replace(" ", "") for x in exp["text"]]
    return False


def _session_payload(db: DB, session: dict) -> dict:
    items = db.table("assessment_items").select("*").in_("id", session["item_order"]).execute().data
    by_id = {i["id"]: _public_item(i) for i in items}
    ordered = [by_id[iid] for iid in session["item_order"] if iid in by_id]
    resps = db.table("assessment_responses").select("*").eq("session_id", session["id"]).order("created_at").execute().data
    return {
        "session": session,
        "items": ordered,
        "responses": resps,
    }


@router.post("/sessions", status_code=status.HTTP_201_CREATED)
def start_or_resume_session(body: StartSessionBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    child = assert_child_access(db, user, body.child_id, parent_only=True)
    if body.avatar:
        db.table("children").update({"avatar": body.avatar}).eq("id", child["id"]).execute()

    existing = (
        db.table("assessment_sessions")
        .select("*")
        .eq("child_id", child["id"])
        .in_("status", ["in_progress", "paused"])
        .order("started_at", desc=True)
        .limit(1)
        .execute()
        .data
    )
    if existing:
        s = existing[0]
        if s["status"] == "paused":
            s = db.table("assessment_sessions").update({"status": "in_progress"}).eq("id", s["id"]).execute().data[0]
        return _session_payload(db, s)

    all_items = db.table("assessment_items").select("*").execute().data
    by_mission: dict[str, list[dict]] = {}
    for it in all_items:
        by_mission.setdefault(it["mission"], []).append(it)
    missions = list(by_mission.keys())
    random.shuffle(missions)
    chosen = [random.choice(by_mission[m])["id"] for m in missions[: body.activity_count]]
    if not chosen:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, detail={"code": "no_items", "message": "Aucune mission d'évaluation disponible."})

    session = db.table("assessment_sessions").insert({
        "child_id": child["id"],
        "started_by": user.id,
        "concept_id": body.concept_id,
        "status": "in_progress",
        "item_order": chosen,
        "current_index": 0,
        "settings": {"activity_count": len(chosen)},
    }).execute().data[0]
    audit(db, user.id, "assessment.started", "assessment_sessions", session["id"])
    return _session_payload(db, session)


@router.get("/sessions/{session_id}")
def get_session(session_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    s = db.table("assessment_sessions").select("*").eq("id", session_id).maybe_single().execute()
    if not s or not s.data:
        raise not_found("Session d'évaluation")
    assert_child_access(db, user, s.data["child_id"])
    return _session_payload(db, s.data)


@router.post("/sessions/{session_id}/pause")
def pause_session(session_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    s = db.table("assessment_sessions").select("*").eq("id", session_id).maybe_single().execute()
    if not s or not s.data:
        raise not_found("Session d'évaluation")
    assert_child_access(db, user, s.data["child_id"], parent_only=True)
    updated = db.table("assessment_sessions").update({"status": "paused"}).eq("id", session_id).execute().data[0]
    return {"session": updated}


@router.post("/sessions/{session_id}/responses")
def submit_response(session_id: str, body: SubmitResponseBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db),
                    lang: Lang = Depends(get_lang)):
    s = db.table("assessment_sessions").select("*").eq("id", session_id).maybe_single().execute()
    if not s or not s.data:
        raise not_found("Session d'évaluation")
    session = s.data
    assert_child_access(db, user, session["child_id"], parent_only=True)

    existing = db.table("assessment_responses").select("*").eq("idempotency_key", body.idempotency_key).maybe_single().execute()
    if existing and existing.data:
        return {"response": existing.data, "feedback": tr(lang, "fb.duplicate"), "feedback_code": "duplicate", "duplicate": True}

    item = db.table("assessment_items").select("*").eq("id", body.item_id).maybe_single().execute()
    if not item or not item.data:
        raise not_found("Mission")
    it = item.data

    if body.outcome_override in ("skipped", "unclear"):
        outcome = body.outcome_override
        assistance = "not_completed"
        feedback_code = outcome
    else:
        ok = _evaluate(it, body.answer)
        outcome = "correct" if ok else "incorrect"
        assistance = "hint" if body.help_requested else ("repeated_instruction" if body.instruction_replays > 1 else "independent")
        # Encouraging, effort-focused feedback — never punitive, never a score.
        feedback_code = "correct" if ok else "incorrect"

    row = {
        "session_id": session_id,
        "item_id": it["id"],
        "child_id": session["child_id"],
        "concept_id": it["concept_id"],
        "representation": it["representation"],
        "difficulty": it["difficulty"],
        "outcome": outcome,
        "answer": body.answer,
        "attempts": body.attempts,
        "help_requested": body.help_requested,
        "instruction_replays": body.instruction_replays,
        "assistance": assistance,
        "response_ms": body.response_ms,
        "idempotency_key": body.idempotency_key,
    }
    try:
        saved = db.table("assessment_responses").insert(row).execute().data[0]
    except UniqueViolation:
        saved = db.table("assessment_responses").select("*").eq("idempotency_key", body.idempotency_key).maybe_single().execute().data

    next_idx = min(len(session["item_order"]), int(session.get("current_index", 0)) + 1)
    db.table("assessment_sessions").update({"current_index": next_idx}).eq("id", session_id).execute()

    return {"response": saved, "feedback": tr(lang, f"fb.{feedback_code}"), "feedback_code": feedback_code, "outcome": outcome,
            "next_index": next_idx, "duplicate": False}


@router.post("/sessions/{session_id}/complete")
def complete_session(
    session_id: str,
    body: CompleteSessionBody,
    user: CurrentUser = Depends(get_current_user),
    db: DB = Depends(get_db),
    ai: AIService = Depends(get_ai_service),
    lang: Lang = Depends(get_lang),
):
    s = db.table("assessment_sessions").select("*").eq("id", session_id).maybe_single().execute()
    if not s or not s.data:
        raise not_found("Session d'évaluation")
    session = s.data
    child = assert_child_access(db, user, session["child_id"], parent_only=True)

    updated = db.table("assessment_sessions").update({
        "status": "completed",
        "stated_preference": body.stated_preference,
        "parent_observation": body.parent_observation,
        "completed_at": now_iso(),
    }).eq("id", session_id).execute().data[0]

    db.table("children").update({"onboarding_completed": True, "onboarding_step": 5}).eq("id", child["id"]).execute()

    if body.parent_observation:
        db.table("parent_teacher_observations").insert({
            "child_id": child["id"],
            "author_id": user.id,
            "author_role": "parent",
            "content": body.parent_observation,
            "context": "initial_assessment",
            "concept_id": session["concept_id"],
            "shared": True,
        }).execute()

    resps = db.table("assessment_responses").select("*").eq("session_id", session_id).order("created_at").execute().data
    summary = assessment_summary(resps, lang)

    saved_rec = None
    ai_error = None
    try:
        rec = ai.recommend(RecommendationRequest(
            child=child_context(db, child),
            trigger="assessment_completed",
            assessment_observations=resps,
            current_concept_id=session["concept_id"],
            output_language=lang,
        ))
        saved_rec = db.table("educational_recommendations").insert({
            "child_id": child["id"],
            "action": rec.action,
            "target_concept_id": rec.target_concept_id,
            "representation": rec.representation,
            "difficulty": rec.difficulty,
            "supporting_observations": [o.model_dump() for o in rec.supporting_observations],
            "explanation": rec.explanation,
            "requires_teacher_review": rec.requires_teacher_review,
            "status": "proposed",
            "provenance": rec.provenance,
            "contract_version": rec.contract_version,
            "language": lang,
        }).execute().data[0]
    except AIServiceError as e:
        ai_error = {"code": e.code, "message": e.message}

    audit(db, user.id, "assessment.completed", "assessment_sessions", session_id)
    return {"session": updated, "adult_summary": summary, "recommendation": saved_rec, "ai_error": ai_error}
