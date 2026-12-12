"""Secure teacher invitations and classroom management."""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.db import DB, get_db, now_iso
from app.security.auth import CurrentUser, get_current_user
from app.security.authz import assert_child_access, assert_classroom_owner, audit, not_found, require_role
from app.services.invitations import check_invitation, generate_code, hash_code, new_expiry

router = APIRouter(prefix="/api", tags=["classrooms & invitations"])


class CreateInvitationBody(BaseModel):
    child_id: str


class RedeemInvitationBody(BaseModel):
    code: str = Field(min_length=4, max_length=24)
    classroom_id: str


class CreateClassroomBody(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    grade: str = "4e année primaire"
    subject: str = "Mathématiques"
    school_year: str = "2026-2027"


@router.post("/invitations", status_code=status.HTTP_201_CREATED)
def create_invitation(body: CreateInvitationBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    require_role(user, "parent")
    child = assert_child_access(db, user, body.child_id, parent_only=True)
    code = generate_code()
    inv = db.table("teacher_invitations").insert({
        "child_id": child["id"],
        "created_by": user.id,
        "token_hash": hash_code(code),
        "code_hint": code[-2:],
        "status": "active",
        "expires_at": new_expiry().isoformat(),
    }).execute().data[0]
    audit(db, user.id, "invitation.created", "teacher_invitations", inv["id"], {"child_id": child["id"]})
    # Return plaintext code ONCE; token_hash is never returned.
    return {
        "id": inv["id"],
        "child_id": child["id"],
        "code": code,
        "code_hint": inv["code_hint"],
        "status": inv["status"],
        "expires_at": inv["expires_at"],
    }


@router.get("/invitations")
def list_invitations(child_id: str | None = None, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    require_role(user, "parent")
    q = db.table("teacher_invitations").select("*").eq("created_by", user.id).order("created_at", desc=True)
    if child_id:
        assert_child_access(db, user, child_id, parent_only=True)
        q = q.eq("child_id", child_id)
    rows = q.execute().data
    # Never expose token_hash
    return [{k: v for k, v in r.items() if k != "token_hash"} for r in rows]


@router.post("/invitations/{invitation_id}/revoke")
def revoke_invitation(invitation_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    require_role(user, "parent")
    res = db.table("teacher_invitations").select("*").eq("id", invitation_id).maybe_single().execute()
    inv = res.data if res else None
    if not inv or inv["created_by"] != user.id:
        raise not_found("Invitation")

    updated = db.table("teacher_invitations").update({"status": "revoked", "revoked_at": now_iso()}).eq("id", invitation_id).execute().data[0]
    # Also revoke any active classroom membership created by this invitation
    if inv.get("classroom_id"):
        db.table("classroom_memberships").update({"status": "revoked", "ended_at": now_iso()}).eq("classroom_id", inv["classroom_id"]).eq("child_id", inv["child_id"]).eq("status", "active").execute()
    audit(db, user.id, "invitation.revoked", "teacher_invitations", invitation_id)
    return {k: v for k, v in updated.items() if k != "token_hash"}


@router.post("/invitations/redeem")
def redeem_invitation(body: RedeemInvitationBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    room = assert_classroom_owner(db, user, body.classroom_id)
    thash = hash_code(body.code)
    res = db.table("teacher_invitations").select("*").eq("token_hash", thash).maybe_single().execute()
    inv = res.data if res else None
    chk = check_invitation(inv, now=datetime.now(timezone.utc))
    if not chk.ok:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail={"code": f"invitation_{chk.code}", "message": chk.message})

    assert inv is not None
    # Check if already enrolled
    existing = db.table("classroom_memberships").select("*").eq("classroom_id", room["id"]).eq("child_id", inv["child_id"]).eq("status", "active").maybe_single().execute()
    if not (existing and existing.data):
        db.table("classroom_memberships").insert({
            "classroom_id": room["id"],
            "child_id": inv["child_id"],
            "status": "active",
            "invitation_id": inv["id"],
        }).execute()

    db.table("teacher_invitations").update({
        "status": "used",
        "used_by": user.id,
        "used_at": now_iso(),
        "classroom_id": room["id"],
    }).eq("id", inv["id"]).execute()

    child = db.table("children").select("id,pseudonym,grade,parent_id").eq("id", inv["child_id"]).maybe_single().execute().data
    if child:
        db.table("notifications").insert({
            "user_id": child["parent_id"],
            "kind": "teacher_connected",
            "title": "Enseignant connecté",
            "body": f"{user.display_name} a relié {child['pseudonym']} à la classe {room['name']}.",
            "link": f"/parent/children/{child['id']}",
        }).execute()
    audit(db, user.id, "invitation.redeemed", "classroom_memberships", inv["child_id"], {"classroom_id": room["id"]})
    return {"status": "connected", "classroom_id": room["id"], "child": child}


@router.post("/classrooms", status_code=status.HTTP_201_CREATED)
def create_classroom(body: CreateClassroomBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    require_role(user, "teacher")
    room = db.table("classrooms").insert({"teacher_id": user.id, **body.model_dump()}).execute().data[0]
    audit(db, user.id, "classroom.created", "classrooms", room["id"])
    return room


@router.get("/classrooms")
def list_classrooms(user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    if user.role == "teacher":
        rooms = db.table("classrooms").select("*").eq("teacher_id", user.id).order("created_at", desc=True).execute().data
        out = []
        for r in rooms:
            mems = db.table("classroom_memberships").select("child_id").eq("classroom_id", r["id"]).eq("status", "active").execute().data
            out.append({**r, "student_count": len(mems)})
        return out
    # Parents see classrooms their children are actively enrolled in
    children = db.table("children").select("id").eq("parent_id", user.id).execute().data
    cids = [c["id"] for c in children]
    if not cids:
        return []
    mems = db.table("classroom_memberships").select("*").in_("child_id", cids).eq("status", "active").execute().data
    rids = list({m["classroom_id"] for m in mems})
    if not rids:
        return []
    return db.table("classrooms").select("*").in_("id", rids).execute().data


@router.get("/classrooms/{classroom_id}")
def get_classroom(classroom_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    room = assert_classroom_owner(db, user, classroom_id)
    mems = db.table("classroom_memberships").select("*").eq("classroom_id", classroom_id).eq("status", "active").execute().data
    concepts = {c["id"]: c["label_fr"] for c in db.table("educational_concepts").select("id,label_fr").execute().data}
    students = []
    for m in mems:
        c = db.table("children").select("id,pseudonym,avatar,grade,preferred_language,current_objective_concept_id,share_educational_context").eq("id", m["child_id"]).maybe_single().execute().data
        if not c:
            continue
        a11y = db.table("accessibility_preferences").select("required_accommodations,audio_enabled,quiet_mode").eq("child_id", c["id"]).maybe_single().execute()
        pending = db.table("adapted_variants").select("id").eq("child_id", c["id"]).eq("status", "published").execute().data
        last_att = db.table("exercise_attempts").select("created_at,is_correct,assistance").eq("child_id", c["id"]).order("created_at", desc=True).limit(1).execute().data
        # Never expose medical info in classroom cards
        students.append({
            **c,
            "membership_id": m["id"],
            "current_objective_label": concepts.get(c.get("current_objective_concept_id") or "", "Fractions"),
            "accommodations": ((a11y.data or {}).get("required_accommodations") if a11y else []) or [],
            "pending_homework_count": len(pending),
            "last_activity": last_att[0] if last_att else None,
        })
    assignments = db.table("assignments").select("*").eq("classroom_id", classroom_id).order("created_at", desc=True).execute().data
    return {"classroom": room, "students": students, "assignments": assignments}


@router.delete("/classrooms/{classroom_id}/members/{child_id}")
def remove_membership(classroom_id: str, child_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    # Allowed for either the classroom's teacher or the child's parent (revocation)
    child = assert_child_access(db, user, child_id)
    if user.role == "teacher":
        assert_classroom_owner(db, user, classroom_id)
    updated = (
        db.table("classroom_memberships")
        .update({"status": "revoked" if user.role == "parent" else "removed", "ended_at": now_iso()})
        .eq("classroom_id", classroom_id)
        .eq("child_id", child["id"])
        .eq("status", "active")
        .execute()
        .data
    )
    if not updated:
        raise not_found("Inscription")
    audit(db, user.id, "membership.ended", "classroom_memberships", child["id"], {"classroom_id": classroom_id})
    return {"status": "ended"}
