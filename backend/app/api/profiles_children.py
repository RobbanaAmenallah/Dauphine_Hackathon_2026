"""User profile, child onboarding, accessibility preferences, and dynamic learning profile."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.db import DB, get_db, now_iso
from app.i18n import Lang, get_lang
from app.integrations.ai_client import AIService, AIServiceError, get_ai_service
from app.security.auth import CurrentUser, get_current_user
from app.security.authz import assert_child_access, audit, is_parent_of, require_role
from app.services.profile_service import (
    assessment_responses_for,
    assessment_summary,
    attempts_for,
    indicator_statements,
    representation_observations,
)

router = APIRouter(prefix="/api", tags=["profiles & children"])


class ProfileUpdate(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=80)
    locale: str | None = Field(default=None, pattern="^(fr|ar)$")
    school_name: str | None = Field(default=None, max_length=120)
    onboarding_completed: bool | None = None


class ChildCreate(BaseModel):
    pseudonym: str = Field(min_length=1, max_length=40)
    age: int | None = Field(default=None, ge=4, le=16)
    grade: str = "4e année primaire"
    preferred_language: str = Field(default="fr", pattern="^(fr|ar)$")
    curriculum: str = "Programme tunisien"
    avatar: str = "owl"


class ChildUpdate(BaseModel):
    pseudonym: str | None = Field(default=None, min_length=1, max_length=40)
    age: int | None = Field(default=None, ge=4, le=16)
    grade: str | None = None
    preferred_language: str | None = Field(default=None, pattern="^(fr|ar)$")
    curriculum: str | None = None
    avatar: str | None = None
    interests: list[str] | None = None
    strengths: list[str] | None = None
    favorite_activities: list[str] | None = None
    stated_content_preferences: list[str] | None = None
    share_educational_context: bool | None = None
    share_observations: bool | None = None
    onboarding_step: int | None = Field(default=None, ge=1, le=5)
    onboarding_completed: bool | None = None
    current_objective_concept_id: str | None = None
    # Educational context (optional)
    known_barriers: list[str] | None = None
    existing_accommodations: list[str] | None = None
    specialist_recommendations: str | None = None
    observed_difficulties: str | None = None
    # Medical info (stored separately, parent-only)
    disclosed_condition: str | None = None
    medical_notes: str | None = None


class AccessibilityUpdate(BaseModel):
    text_scale: float | None = Field(default=None, ge=0.8, le=2.0)
    comfortable_spacing: bool | None = None
    audio_enabled: bool | None = None
    show_transcript: bool | None = None
    reduced_motion: bool | None = None
    quiet_mode: bool | None = None
    high_contrast: bool | None = None
    show_guide: bool | None = None
    required_accommodations: list[str] | None = None


@router.get("/me")
def get_me(user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    row = db.table("profiles").select("*").eq("id", user.id).maybe_single().execute().data
    return {**row, "email": user.email}


@router.patch("/me")
def update_me(body: ProfileUpdate, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    patch = body.model_dump(exclude_none=True)
    if not patch:
        return get_me(user, db)
    res = db.table("profiles").update(patch).eq("id", user.id).execute()
    return res.data[0]


@router.get("/children")
def list_children(user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    if user.role == "parent":
        rows = db.table("children").select("*").eq("parent_id", user.id).order("created_at").execute().data
    else:
        rooms = db.table("classrooms").select("id").eq("teacher_id", user.id).execute().data
        room_ids = [r["id"] for r in rooms]
        if not room_ids:
            return []
        mems = db.table("classroom_memberships").select("child_id").in_("classroom_id", room_ids).eq("status", "active").execute().data
        cids = list({m["child_id"] for m in mems})
        if not cids:
            return []
        rows = db.table("children").select("*").in_("id", cids).execute().data
    # Attach accessibility preferences (never medical info)
    out = []
    for c in rows:
        a11y = db.table("accessibility_preferences").select("*").eq("child_id", c["id"]).maybe_single().execute()
        out.append({**c, "accessibility": (a11y.data if a11y else None) or {}})
    return out


@router.post("/children", status_code=status.HTTP_201_CREATED)
def create_child(body: ChildCreate, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    require_role(user, "parent")
    child = db.table("children").insert({
        "parent_id": user.id,
        **body.model_dump(),
        "current_objective_concept_id": "fraction_of_quantity",
    }).execute().data[0]
    db.table("accessibility_preferences").upsert({"child_id": child["id"]}, on_conflict="child_id").execute()
    db.table("child_educational_context").upsert({"child_id": child["id"]}, on_conflict="child_id").execute()
    audit(db, user.id, "child.created", "children", child["id"])
    return child


@router.patch("/children/{child_id}")
def update_child(child_id: str, body: ChildUpdate, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    child = assert_child_access(db, user, child_id, parent_only=True)
    data = body.model_dump(exclude_none=True)

    edu_keys = ("known_barriers", "existing_accommodations", "specialist_recommendations", "observed_difficulties")
    edu_patch = {k: data.pop(k) for k in edu_keys if k in data}
    med_cond = data.pop("disclosed_condition", None)
    med_notes = data.pop("medical_notes", None)

    if data.get("share_educational_context") is not None:
        data["consent_recorded_at"] = now_iso()

    if data:
        data["profile_version"] = int(child.get("profile_version", 1)) + 1
        child = db.table("children").update(data).eq("id", child_id).execute().data[0]

    if edu_patch:
        db.table("child_educational_context").upsert({"child_id": child_id, **edu_patch, "updated_at": now_iso()}, on_conflict="child_id").execute()
    if med_cond is not None or med_notes is not None:
        patch = {"child_id": child_id, "updated_at": now_iso()}
        if med_cond is not None:
            patch["disclosed_condition"] = med_cond
        if med_notes is not None:
            patch["notes"] = med_notes
        db.table("child_medical_info").upsert(patch, on_conflict="child_id").execute()

    audit(db, user.id, "child.updated", "children", child_id)
    return child


@router.put("/children/{child_id}/accessibility")
def update_accessibility(child_id: str, body: AccessibilityUpdate, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    child = assert_child_access(db, user, child_id, parent_only=True)
    patch = body.model_dump(exclude_none=True)
    res = db.table("accessibility_preferences").upsert({"child_id": child_id, **patch, "updated_at": now_iso()}, on_conflict="child_id").execute()
    db.table("children").update({"profile_version": int(child.get("profile_version", 1)) + 1}).eq("id", child_id).execute()
    return res.data[0]


@router.get("/children/{child_id}/profile")
def get_child_profile(child_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db), lang: Lang = Depends(get_lang)):
    child = assert_child_access(db, user, child_id)
    is_parent = is_parent_of(db, user, child)

    a11y = db.table("accessibility_preferences").select("*").eq("child_id", child_id).maybe_single().execute()
    edu_ctx = None
    if is_parent or child.get("share_educational_context"):
        r = db.table("child_educational_context").select("*").eq("child_id", child_id).maybe_single().execute()
        edu_ctx = r.data if r else None

    medical = None
    if is_parent:
        r = db.table("child_medical_info").select("*").eq("child_id", child_id).maybe_single().execute()
        medical = r.data if r else None

    concepts = db.table("educational_concepts").select("*").execute().data
    concept_labels = {c["id"]: (c.get("label_ar") if lang == "ar" and c.get("label_ar") else c["label_fr"]) for c in concepts}

    attempts = attempts_for(db, child_id)
    assess_resps = assessment_responses_for(db, child_id)
    recs = db.table("educational_recommendations").select("*").eq("child_id", child_id).order("created_at", desc=True).limit(10).execute().data
    obs_q = db.table("parent_teacher_observations").select("*").eq("child_id", child_id).order("created_at", desc=True).limit(20).execute().data
    observations = [o for o in obs_q if o.get("shared") or o.get("author_id") == user.id]
    variants = db.table("adapted_variants").select("id,title,assignment_id,status,representation,generation_mode,provenance,created_at,published_at").eq("child_id", child_id).order("created_at", desc=True).limit(15).execute().data
    if is_parent:
        variants = [v for v in variants if v["status"] == "published" or (v.get("assignment_id") is None and v["status"] in ("ready", "approved"))]

    return {
        "child": child,
        "accessibility": (a11y.data if a11y else None) or {},
        "educational_context": edu_ctx,
        "medical_info": medical,  # strictly None for teachers
        "assessment": assessment_summary(assess_resps, lang),
        "indicators": indicator_statements(attempts, concept_labels, lang),
        "representation_observations": representation_observations(attempts),
        "recent_attempts": list(reversed(attempts[-12:])),
        "recommendations": recs,
        "observations": observations,
        "recent_variants": variants,
        "current_concept": next((c for c in concepts if c["id"] == child.get("current_objective_concept_id")), None),
    }


@router.get("/children/{child_id}/weekly-summary")
def get_weekly_summary(
    child_id: str,
    user: CurrentUser = Depends(get_current_user),
    db: DB = Depends(get_db),
    ai: AIService = Depends(get_ai_service),
    lang: Lang = Depends(get_lang),
):
    child = assert_child_access(db, user, child_id)
    attempts = attempts_for(db, child_id)
    reps = representation_observations(attempts)
    best = max(reps, key=lambda r: r["independent_successes"], default=None)
    concept = db.table("educational_concepts").select("label_fr,label_ar").eq("id", child.get("current_objective_concept_id", "")).maybe_single().execute()
    facts = {
        "completed": len(attempts),
        "independent_successes": sum(1 for a in attempts if a.get("is_correct") and a["assistance"] == "independent"),
        "helpful_representation": best["representation"] if best and best["independent_successes"] >= 2 else None,
        "current_objective": ((concept.data.get("label_ar") if lang == "ar" else None) or concept.data["label_fr"]) if concept and concept.data else None,
    }
    try:
        return {**ai.weekly_summary(child_id, facts, lang).model_dump(), "language": lang}
    except AIServiceError as e:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, detail={"code": e.code, "message": e.message}) from e
