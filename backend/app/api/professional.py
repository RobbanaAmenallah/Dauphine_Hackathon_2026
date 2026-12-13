"""Professional space (pédopsychiatre / ergothérapeute): consent-gated oversight of the adaptive module.

NOT a diagnostic or prescription tool. A professional may review, endorse or flag adaptive decisions, set oversight
controls (pause, representation, difficulty cap, sign-off) and leave recommendations. Hard accessibility requirements
can only be changed by an authorised adult (parent) — a professional's change request is a recommendation.
Access exists only while a guardian consent is active; the parent can revoke it at any time.
"""
from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.api.adaptive import active_pro_access, resolve_learner
from app.db import DB, get_db, now_iso
from app.engine import service as svc
from app.security.auth import CurrentUser, get_current_user
from app.security.authz import assert_child_access, audit, is_parent_of, not_found, require_role

router = APIRouter(prefix="/api", tags=["professional"])
SCOPES = {"progress", "profile", "control"}
DISCLAIMER = "Outil d'aide à l'observation : aucun diagnostic ni prescription n'est produit par la plateforme."


# ------------------------------------------------------------------ guardian side (consent)
class GrantBody(BaseModel):
    professional_id: str
    scopes: list[str] = Field(default_factory=lambda: ["progress"])


@router.get("/professionals")
def list_professionals(user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    require_role(user, "parent")
    rows = [p for p in db.table("profiles").select("*").execute().data if p.get("role") == "professional"]
    return {"professionals": [{"id": p["id"], "display_name": p["display_name"], "specialty": p.get("specialty")} for p in rows]}


@router.get("/children/{child_id}/professional-access")
def list_access(child_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    assert_child_access(db, user, child_id, parent_only=True)
    rows = db.table("professional_access").select("*").eq("child_id", child_id).order("created_at").execute().data
    names = {p["id"]: p["display_name"] for p in db.table("profiles").select("*").execute().data}
    return {"access": [{**r, "professional_name": names.get(r["professional_id"])} for r in rows]}


@router.post("/children/{child_id}/professional-access")
def grant_access(child_id: str, body: GrantBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    assert_child_access(db, user, child_id, parent_only=True)
    pro = db.table("profiles").select("*").eq("id", body.professional_id).maybe_single().execute().data
    if not pro or pro.get("role") != "professional":
        raise not_found("Professionnel")
    scopes = sorted(set(body.scopes) & SCOPES) or ["progress"]
    for r in db.table("professional_access").select("*").eq("child_id", child_id).eq("professional_id", body.professional_id).eq("status", "active").execute().data:
        db.table("professional_access").update({"status": "revoked", "revoked_at": now_iso()}).eq("id", r["id"]).execute()
    row = db.table("professional_access").insert({"child_id": child_id, "professional_id": body.professional_id, "scopes": scopes,
                                                  "granted_by": user.id, "status": "active", "created_at": now_iso()}).execute().data[0]
    audit(db, user.id, "pro_access.granted", "professional_access", row["id"], {"scopes": scopes})
    return row


@router.delete("/children/{child_id}/professional-access/{access_id}")
def revoke_access(child_id: str, access_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    assert_child_access(db, user, child_id, parent_only=True)
    res = db.table("professional_access").update({"status": "revoked", "revoked_at": now_iso()}).eq("id", access_id).eq("child_id", child_id).execute().data
    if not res:
        raise not_found("Autorisation")
    audit(db, user.id, "pro_access.revoked", "professional_access", access_id, {})
    return {"revoked": True}


@router.get("/children/{child_id}/professional-notes")
def parent_view_notes(child_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    assert_child_access(db, user, child_id, parent_only=True)
    rows = db.table("professional_notes").select("*").eq("child_id", child_id).order("created_at").execute().data
    return {"notes": rows, "disclaimer": DISCLAIMER}


# ------------------------------------------------------------------ professional side
def _pro(user: CurrentUser) -> None:
    require_role(user, "professional")


def _consented_children(db: DB, user: CurrentUser) -> list[dict]:
    rows = db.table("professional_access").select("*").eq("professional_id", user.id).eq("status", "active").execute().data
    return rows


def _learner_for(db: DB, user: CurrentUser, child_id: str, scope: str) -> tuple[dict, dict]:
    if not active_pro_access(db, user, child_id, scope):
        raise not_found("Enfant")
    lr = db.table("adaptive_learners").select("*").eq("child_id", child_id).maybe_single().execute()
    if not lr or not lr.data:
        raise not_found("Enfant")
    ch = db.table("children").select("*").eq("id", child_id).maybe_single().execute().data
    return lr.data, ch


@router.get("/pro/children")
def pro_children(user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    _pro(user)
    out = []
    for a in _consented_children(db, user):
        lr = db.table("adaptive_learners").select("*").eq("child_id", a["child_id"]).maybe_single().execute()
        ch = db.table("children").select("*").eq("id", a["child_id"]).maybe_single().execute().data
        if not ch:
            continue
        lid = lr.data["id"] if lr and lr.data else None
        pending = db.table("adaptive_exercises").select("*").eq("learner_id", lid).eq("status", "pending_signoff").execute().data if lid else []
        out.append({"child_id": ch["id"], "pseudonym": ch["pseudonym"], "age": ch.get("age"), "grade": ch.get("grade"), "scopes": a["scopes"],
                    "learner_id": lid, "pending_signoff": len(pending),
                    "controls": svc.get_controls(db, lid) if lid else None})
    audit(db, user.id, "pro.list_children", "professional_access", None, {"count": len(out)})
    return {"children": out, "disclaimer": DISCLAIMER}


@router.get("/pro/children/{child_id}")
def pro_overview(child_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    _pro(user)
    lr, ch = _learner_for(db, user, child_id, "progress")
    access = next(a for a in _consented_children(db, user) if a["child_id"] == child_id)
    profile_visible = "profile" in access["scopes"]
    mastery = {r["skill_id"]: r["mastery"] for r in db.table("learner_mastery").select("*").eq("learner_id", lr["id"]).execute().data}
    decs = db.table("adaptation_decisions").select("*").eq("learner_id", lr["id"]).order("created_at").execute().data
    reviews = {r["decision_id"]: r for r in db.table("professional_reviews").select("*").eq("learner_id", lr["id"]).execute().data}
    pending = [svc.child_view(e) | {"status": e["status"]} for e in db.table("adaptive_exercises").select("*").eq("learner_id", lr["id"]).eq("status", "pending_signoff").execute().data]
    notes = db.table("professional_notes").select("*").eq("child_id", child_id).order("created_at").execute().data
    audit(db, user.id, "pro.view_child", "children", child_id, {})
    return {
        "child": {"id": ch["id"], "pseudonym": ch["pseudonym"], "age": ch.get("age"), "grade": ch.get("grade")},
        "scopes": access["scopes"], "learner_id": lr["id"],
        "profile": lr["profile"] if profile_visible else None,
        "mastery": mastery, "mastery_note": "Estimations probabilistes (BKT, paramètres non calibrés) : ni notes ni diagnostics.",
        "controls": svc.get_controls(db, lr["id"]),
        "decisions": [{"id": d["id"], "action": d["action"], "rule_id": d["rule_id"], "reason": d["decision"]["reason"],
                       "mastery_before": d["decision"]["mastery_before"], "mastery_after": d["decision"]["mastery_after"],
                       "representation": d["decision"]["representation"], "created_at": d["created_at"], "review": reviews.get(d["id"])} for d in decs],
        "pending_signoff": pending, "notes": notes, "disclaimer": DISCLAIMER,
    }


class ControlsBody(BaseModel):
    adaptation_paused: bool = False
    forced_representation: Literal["abstract_text", "visual_objects", "step_sequence", "diagram"] | None = None
    max_difficulty: int | None = Field(default=None, ge=1, le=3)
    require_signoff: bool = False
    note: str | None = Field(default=None, max_length=500)


@router.put("/pro/children/{child_id}/controls")
def set_controls(child_id: str, body: ControlsBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    _pro(user)
    lr, _ = _learner_for(db, user, child_id, "control")
    row = {"learner_id": lr["id"], **body.model_dump(), "updated_by": user.id, "updated_at": now_iso()}
    db.table("adaptive_controls").upsert(row, on_conflict="learner_id").execute()
    audit(db, user.id, "pro.controls_updated", "adaptive_controls", lr["id"], {k: v for k, v in body.model_dump().items() if k != "note"})
    return {"controls": svc.get_controls(db, lr["id"])}


class ReviewBody(BaseModel):
    verdict: Literal["endorse", "override", "flag"]
    note: str | None = Field(default=None, max_length=500)


@router.post("/pro/children/{child_id}/decisions/{decision_id}/review")
def review_decision(child_id: str, decision_id: str, body: ReviewBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    _pro(user)
    lr, _ = _learner_for(db, user, child_id, "control")
    d = db.table("adaptation_decisions").select("*").eq("id", decision_id).eq("learner_id", lr["id"]).maybe_single().execute()
    if not d or not d.data:
        raise not_found("Décision")
    db.table("professional_reviews").upsert({"decision_id": decision_id, "learner_id": lr["id"], "professional_id": user.id,
                                             "verdict": body.verdict, "note": body.note, "created_at": now_iso()}, on_conflict="decision_id").execute()
    audit(db, user.id, "pro.decision_reviewed", "adaptation_decisions", decision_id, {"verdict": body.verdict})
    return {"decision_id": decision_id, "verdict": body.verdict}


@router.post("/pro/children/{child_id}/exercises/{exercise_id}/approve")
def approve_exercise(child_id: str, exercise_id: str, approve: bool = True, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    _pro(user)
    lr, _ = _learner_for(db, user, child_id, "control")
    ex = db.table("adaptive_exercises").select("*").eq("id", exercise_id).eq("learner_id", lr["id"]).eq("status", "pending_signoff").maybe_single().execute()
    if not ex or not ex.data:
        raise not_found("Exercice")
    db.table("adaptive_exercises").update({"status": "open" if approve else "rejected"}).eq("id", exercise_id).execute()
    audit(db, user.id, "pro.exercise_signoff", "adaptive_exercises", exercise_id, {"approved": approve})
    return {"exercise_id": exercise_id, "status": "open" if approve else "rejected"}


class NoteBody(BaseModel):
    kind: Literal["recommendation", "observation", "profile_change_request"] = "recommendation"
    text: str = Field(min_length=3, max_length=800)


@router.post("/pro/children/{child_id}/notes")
def add_note(child_id: str, body: NoteBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    _pro(user)
    _learner_for(db, user, child_id, "progress")
    row = db.table("professional_notes").insert({"child_id": child_id, "professional_id": user.id, "professional_name": user.display_name,
                                                 "kind": body.kind, "text": body.text, "created_at": now_iso()}).execute().data[0]
    audit(db, user.id, "pro.note_added", "professional_notes", row["id"], {"kind": body.kind})
    return row
