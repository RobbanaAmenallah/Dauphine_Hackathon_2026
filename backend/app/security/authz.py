"""Explicit server-side authorization. Never trusts client-supplied roles or ownership.

Unauthorized access to a resource returns 404 (not 403) so that identifiers cannot
be probed to discover the existence of another family's records.
"""
from __future__ import annotations

from fastapi import HTTPException, status

from app.db import DB
from app.security.auth import CurrentUser


def not_found(what: str = "Ressource") -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, detail={"code": "not_found", "message": f"{what} introuvable."})


def forbidden(message: str = "Action non autorisée.") -> HTTPException:
    return HTTPException(status.HTTP_403_FORBIDDEN, detail={"code": "forbidden", "message": message})


def require_role(user: CurrentUser, role: str) -> None:
    if user.role != role:
        who = {"parent": "parents.", "teacher": "enseignants.", "professional": "professionnels de santé / ergothérapeutes."}.get(role, "autorisés.")
        raise forbidden("Cette action est réservée aux comptes " + who)


def get_child(db: DB, child_id: str) -> dict | None:
    res = db.table("children").select("*").eq("id", child_id).maybe_single().execute()
    return res.data if res else None


def teacher_classrooms(db: DB, teacher_id: str) -> list[dict]:
    return db.table("classrooms").select("*").eq("teacher_id", teacher_id).execute().data


def active_memberships_for_child(db: DB, child_id: str) -> list[dict]:
    return db.table("classroom_memberships").select("*").eq("child_id", child_id).eq("status", "active").execute().data


def is_parent_of(db: DB, user: CurrentUser, child: dict) -> bool:
    return user.role == "parent" and child["parent_id"] == user.id


def is_teacher_of(db: DB, user: CurrentUser, child_id: str) -> bool:
    if user.role != "teacher":
        return False
    mine = {c["id"] for c in teacher_classrooms(db, user.id)}
    return any(m["classroom_id"] in mine for m in active_memberships_for_child(db, child_id))


def assert_child_access(db: DB, user: CurrentUser, child_id: str, *, parent_only: bool = False) -> dict:
    child = get_child(db, child_id)
    if not child:
        raise not_found("Enfant")
    if is_parent_of(db, user, child):
        return child
    if not parent_only and is_teacher_of(db, user, child_id):
        return child
    raise not_found("Enfant")


def assert_classroom_owner(db: DB, user: CurrentUser, classroom_id: str) -> dict:
    require_role(user, "teacher")
    res = db.table("classrooms").select("*").eq("id", classroom_id).maybe_single().execute()
    room = res.data if res else None
    if not room or room["teacher_id"] != user.id:
        raise not_found("Classe")
    return room


def assert_assignment_owner(db: DB, user: CurrentUser, assignment_id: str) -> dict:
    require_role(user, "teacher")
    res = db.table("assignments").select("*").eq("id", assignment_id).maybe_single().execute()
    a = res.data if res else None
    if not a or a["teacher_id"] != user.id:
        raise not_found("Devoir")
    return a


def assert_variant_access(db: DB, user: CurrentUser, variant_id: str, *, teacher_write: bool = False) -> dict:
    res = db.table("adapted_variants").select("*").eq("id", variant_id).maybe_single().execute()
    v = res.data if res else None
    if not v:
        raise not_found("Version adaptée")
    if v.get("assignment_id"):
        a = db.table("assignments").select("*").eq("id", v["assignment_id"]).maybe_single().execute().data
        if user.role == "teacher" and a and a["teacher_id"] == user.id:
            return v
        if teacher_write:
            raise not_found("Version adaptée")
        child = get_child(db, v["child_id"])
        if child and is_parent_of(db, user, child) and v["status"] == "published":
            return v
        raise not_found("Version adaptée")
    # Practice / lesson variants (no assignment): parent of the child, or connected teacher.
    child = get_child(db, v["child_id"])
    if not child:
        raise not_found("Version adaptée")
    if is_teacher_of(db, user, v["child_id"]):
        return v
    if not teacher_write and is_parent_of(db, user, child) and v["status"] in ("ready", "approved", "published"):
        return v
    raise not_found("Version adaptée")


def audit(db: DB, actor_id: str | None, action: str, entity: str, entity_id: str | None, details: dict | None = None) -> None:
    # Never log tokens, codes, medical information or free-text observations here.
    try:
        db.table("audit_events").insert({"actor_id": actor_id, "action": action, "entity": entity,
                                         "entity_id": entity_id, "details": details or {}}).execute()
    except Exception:  # noqa: BLE001 - auditing must never break the user flow
        pass
