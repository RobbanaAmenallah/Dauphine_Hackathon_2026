"""Confirmed attempts, continuous feedback loop, observations, messaging, analytics, and knowledge graph read."""
from __future__ import annotations

from collections import defaultdict
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from pydantic import BaseModel, Field

from app.db import DB, get_db, now_iso
from app.integrations.ai_client import AIService, AIServiceError, get_ai_service
from app.i18n import Lang, get_lang, tr
from app.integrations.contracts import AssistanceLevel, Representation
from app.security.auth import CurrentUser, get_current_user
from app.security.authz import assert_child_access, audit, is_parent_of, is_teacher_of, not_found, require_role
from app.services.feedback_service import record_confirmed_attempt
from app.services.profile_service import attempts_for, indicator_statements, representation_observations

router = APIRouter(prefix="/api", tags=["feedback, collaboration & analytics"])


class SubmitAttemptBody(BaseModel):
    child_id: str
    variant_id: str | None = None
    assignment_id: str | None = None
    concept_id: str = "fraction_of_quantity"
    representation: Representation = "accessible_text"
    difficulty: int = Field(default=2, ge=1, le=5)
    child_answer: str | None = Field(default=None, max_length=200)
    is_correct: bool | None = None
    assistance: AssistanceLevel
    completion_mode: str = Field(default="digital", pattern="^(digital|paper)$")
    answer_source: str = Field(default="adult_entry", pattern="^(adult_entry|child_digital|photo_extraction_confirmed)$")
    observation: str | None = Field(default=None, max_length=1500)
    idempotency_key: str = Field(min_length=3, max_length=120)
    generate_next: bool = True
    # Language of the next educational exercise (defaults to the child's preferred language).
    target_language: Literal["fr", "ar"] | None = None


class DecideRecommendationBody(BaseModel):
    status: str = Field(pattern="^(accepted|modified|rejected)$")
    decision_note: str | None = Field(default=None, max_length=800)


class CreateObservationBody(BaseModel):
    child_id: str
    content: str = Field(min_length=2, max_length=2000)
    context: str = "home"
    concept_id: str | None = None
    shared: bool = True


class SendMessageBody(BaseModel):
    child_id: str
    recipient_id: str
    body: str = Field(min_length=1, max_length=4000)


# ------------------------------------------------------------------ Feedback loop

@router.post("/attempts")
def submit_attempt(
    body: SubmitAttemptBody,
    user: CurrentUser = Depends(get_current_user),
    db: DB = Depends(get_db),
    ai: AIService = Depends(get_ai_service),
    lang: Lang = Depends(get_lang),
):
    child = assert_child_access(db, user, body.child_id)
    res = record_confirmed_attempt(
        db,
        ai,
        child=child,
        concept_id=body.concept_id,
        representation=body.representation,
        difficulty=body.difficulty,
        child_answer=body.child_answer,
        is_correct=body.is_correct,
        assistance=body.assistance,
        completion_mode=body.completion_mode,
        answer_source=body.answer_source,
        confirmed_by=user.id,
        confirmed_role=user.role,
        observation=body.observation,
        idempotency_key=body.idempotency_key,
        variant_id=body.variant_id,
        assignment_id=body.assignment_id,
        generate_next=body.generate_next,
        ui_lang=lang,
        content_lang=body.target_language or child.get("preferred_language", "fr"),
    )
    audit(db, user.id, "attempt.confirmed", "exercise_attempts", res["attempt"]["id"], {"duplicate": res["duplicate"]})
    return res


@router.post("/attempts/extract-photo")
def extract_answer_photo(
    child_id: str = Form(...),
    photo: UploadFile = File(...),
    expected_format: str | None = Form(default=None),
    user: CurrentUser = Depends(get_current_user),
    db: DB = Depends(get_db),
    ai: AIService = Depends(get_ai_service),
):
    assert_child_access(db, user, child_id)
    mime = (photo.content_type or "").lower()
    if mime not in {"image/png", "image/jpeg", "image/webp"}:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail={"code": "unsupported_file_format", "message": "Utilisez une image PNG, JPEG ou WEBP."})
    data = photo.file.read()
    try:
        return ai.extract_answer(photo=data, mime=mime, expected_format=expected_format).model_dump()
    except AIServiceError as e:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, detail={"code": e.code, "message": e.message}) from e


@router.post("/recommendations/{rec_id}/decide")
def decide_recommendation(rec_id: str, body: DecideRecommendationBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    res = db.table("educational_recommendations").select("*").eq("id", rec_id).maybe_single().execute()
    rec = res.data if res else None
    if not rec:
        raise not_found("Recommandation")
    assert_child_access(db, user, rec["child_id"])
    if rec.get("requires_teacher_review") and user.role != "teacher":
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail={"code": "teacher_review_required", "message": "Cette recommandation nécessite la validation de l'enseignant."})
    updated = db.table("educational_recommendations").update({
        "status": body.status,
        "decided_by": user.id,
        "decided_at": now_iso(),
        "decision_note": body.decision_note,
    }).eq("id", rec_id).execute().data[0]
    audit(db, user.id, f"recommendation.{body.status}", "educational_recommendations", rec_id)
    return updated


# ------------------------------------------------------------------ Observations & Messaging

@router.get("/observations")
def list_observations(child_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    assert_child_access(db, user, child_id)
    rows = db.table("parent_teacher_observations").select("*").eq("child_id", child_id).order("created_at", desc=True).execute().data
    return [r for r in rows if r.get("shared") or r.get("author_id") == user.id]


@router.post("/observations", status_code=status.HTTP_201_CREATED)
def create_observation(body: CreateObservationBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    child = assert_child_access(db, user, body.child_id)
    row = db.table("parent_teacher_observations").insert({
        "child_id": child["id"],
        "author_id": user.id,
        "author_role": user.role,
        "content": body.content,
        "context": body.context,
        "concept_id": body.concept_id,
        "shared": body.shared,
    }).execute().data[0]
    return row


@router.post("/observations/summarize")
def summarize_observations(
    child_id: str,
    user: CurrentUser = Depends(get_current_user),
    db: DB = Depends(get_db),
    ai: AIService = Depends(get_ai_service),
    lang: Lang = Depends(get_lang),
):
    child = assert_child_access(db, user, child_id)
    rows = db.table("parent_teacher_observations").select("*").eq("child_id", child_id).order("created_at", desc=True).limit(10).execute().data
    visible = [r for r in rows if r.get("shared") or r.get("author_id") == user.id]
    try:
        return {**ai.summarize_observations(child_id, visible, lang).model_dump(), "language": lang}
    except AIServiceError as e:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, detail={"code": e.code, "message": e.message}) from e


@router.get("/messages")
def list_messages(child_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    child = assert_child_access(db, user, child_id)
    msgs = db.table("messages").select("*").eq("child_id", child_id).order("created_at").execute().data
    # Also return the counterpart contact (teacher(s) for parent, parent for teacher)
    contacts = []
    if is_parent_of(db, user, child):
        mems = db.table("classroom_memberships").select("classroom_id").eq("child_id", child_id).eq("status", "active").execute().data
        for m in mems:
            room = db.table("classrooms").select("teacher_id,name").eq("id", m["classroom_id"]).maybe_single().execute().data
            if room:
                t = db.table("profiles").select("id,display_name,role").eq("id", room["teacher_id"]).maybe_single().execute().data
                if t:
                    contacts.append({**t, "classroom_name": room["name"]})
    elif is_teacher_of(db, user, child_id):
        p = db.table("profiles").select("id,display_name,role").eq("id", child["parent_id"]).maybe_single().execute().data
        if p:
            contacts.append(p)
    return {"messages": [m for m in msgs if m["sender_id"] == user.id or m["recipient_id"] == user.id], "contacts": contacts}


@router.post("/messages", status_code=status.HTTP_201_CREATED)
def send_message(body: SendMessageBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    child = assert_child_access(db, user, body.child_id)
    # Verify recipient is legitimately connected to this child
    allowed_recipients = set()
    if is_parent_of(db, user, child):
        mems = db.table("classroom_memberships").select("classroom_id").eq("child_id", child["id"]).eq("status", "active").execute().data
        for m in mems:
            room = db.table("classrooms").select("teacher_id").eq("id", m["classroom_id"]).maybe_single().execute().data
            if room:
                allowed_recipients.add(room["teacher_id"])
    else:
        allowed_recipients.add(child["parent_id"])
    if body.recipient_id not in allowed_recipients:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail={"code": "invalid_recipient", "message": "Destinataire non relié à cet enfant."})

    msg = db.table("messages").insert({
        "child_id": child["id"],
        "sender_id": user.id,
        "recipient_id": body.recipient_id,
        "body": body.body,
    }).execute().data[0]
    recipient = db.table("profiles").select("locale").eq("id", body.recipient_id).maybe_single().execute()
    rlang = ((recipient.data or {}).get("locale") if recipient else None) or "fr"
    db.table("notifications").insert({
        "user_id": body.recipient_id,
        "kind": "message",
        "title": tr(rlang, "notif.message_title", name=user.display_name),
        "body": body.body[:120],
        "link": "/teacher/messages" if user.role == "parent" else "/parent/messages",
    }).execute()
    return msg


@router.get("/notifications")
def list_notifications(user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    return db.table("notifications").select("*").eq("user_id", user.id).order("created_at", desc=True).limit(20).execute().data


@router.post("/notifications/{notif_id}/read")
def mark_notification_read(notif_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    res = db.table("notifications").update({"read_at": now_iso()}).eq("id", notif_id).eq("user_id", user.id).execute()
    return res.data[0] if res.data else {"status": "ok"}


# ------------------------------------------------------------------ Knowledge Graph Read (edge-type filtered)

@router.get("/concepts")
def list_concepts(relationship: str | None = None, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    concepts = db.table("educational_concepts").select("*").execute().data
    q = db.table("concept_relationships").select("*")
    if relationship in ("PREREQUISITE", "SIMILAR_TO"):
        q = q.eq("relationship", relationship)
    edges = q.execute().data
    return {"concepts": concepts, "relationships": edges}


# ------------------------------------------------------------------ Analytics (transparent observations, no inclusion score)

def _concept_labels(db: DB, lang: str) -> dict[str, str]:
    rows = db.table("educational_concepts").select("id,label_fr,label_ar").execute().data
    return {c["id"]: (c.get("label_ar") if lang == "ar" and c.get("label_ar") else c["label_fr"]) for c in rows}


@router.get("/analytics/parent")
def parent_analytics(child_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db), lang: Lang = Depends(get_lang)):
    assert_child_access(db, user, child_id, parent_only=True)
    attempts = attempts_for(db, child_id)
    concepts = _concept_labels(db, lang)
    assist_counts: dict[str, int] = defaultdict(int)
    for a in attempts:
        assist_counts[a["assistance"]] += 1
    return {
        "total_completed": len(attempts),
        "independent_successes": sum(1 for a in attempts if a.get("is_correct") and a["assistance"] == "independent"),
        "indicators": indicator_statements(attempts, concepts, lang),
        "by_representation": representation_observations(attempts),
        "by_assistance": [{"assistance": k, "count": v} for k, v in assist_counts.items()],
        "timeline": [
            {"date": a["created_at"][:10], "concept_id": a["concept_id"], "concept": concepts.get(a["concept_id"], a["concept_id"]), "representation": a["representation"],
             "is_correct": a.get("is_correct"), "assistance": a["assistance"]}
            for a in attempts[-20:]
        ],
    }


@router.get("/analytics/teacher")
def teacher_analytics(classroom_id: str | None = None, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db), lang: Lang = Depends(get_lang)):
    require_role(user, "teacher")
    rooms = db.table("classrooms").select("*").eq("teacher_id", user.id).execute().data
    room_ids = [classroom_id] if classroom_id and any(r["id"] == classroom_id for r in rooms) else [r["id"] for r in rooms]
    if not room_ids:
        return {"students_count": 0, "assignments_count": 0, "pending_reviews": 0, "by_concept": [], "adaptations_total": 0}
    mems = db.table("classroom_memberships").select("child_id").in_("classroom_id", room_ids).eq("status", "active").execute().data
    cids = list({m["child_id"] for m in mems})
    assignments = db.table("assignments").select("*").in_("classroom_id", room_ids).execute().data
    aids = [a["id"] for a in assignments]
    variants = db.table("adapted_variants").select("*").in_("assignment_id", aids).eq("is_current", True).execute().data if aids else []
    attempts = db.table("exercise_attempts").select("*").in_("child_id", cids).execute().data if cids else []
    concepts = _concept_labels(db, lang)
    recs_pending = (
        db.table("educational_recommendations").select("id").in_("child_id", cids).eq("requires_teacher_review", True).eq("status", "proposed").execute().data
        if cids
        else []
    )
    by_concept: dict[str, dict] = {}
    for a in attempts:
        cid = a["concept_id"]
        g = by_concept.setdefault(cid, {"concept_id": cid, "label": concepts.get(cid, cid), "attempts": 0, "independent": 0, "assisted": 0, "unsuccessful": 0})
        g["attempts"] += 1
        if a.get("is_correct") and a["assistance"] == "independent":
            g["independent"] += 1
        elif a.get("is_correct"):
            g["assisted"] += 1
        else:
            g["unsuccessful"] += 1
    return {
        "students_count": len(cids),
        "assignments_count": len(assignments),
        "adaptations_total": len(variants),
        "adaptations_published": sum(1 for v in variants if v["status"] == "published"),
        "pending_reviews": sum(1 for v in variants if v["status"] in ("ready", "requires_review")) + len(recs_pending),
        "by_concept": list(by_concept.values()),
    }
