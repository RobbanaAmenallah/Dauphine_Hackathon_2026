"""Local-dev seed: fictional adaptive learners linked to the demo children, plus professional consents."""
from __future__ import annotations

from app.db import DB, now_iso
from app.engine import service as svc
from app.engine.models import AccessibilityRequirements, LearnerProfile

REP_MAP = {"standard_text": "abstract_text", "accessible_text": "abstract_text", "diagram": "diagram", "objects": "visual_objects",
           "step_by_step": "step_sequence", "audio": "abstract_text"}


def profile_from_child(db: DB, child: dict) -> LearnerProfile:
    """Maps the existing child record to a LearnerProfile. Requirements vs preferences stay separate."""
    pref = (db.table("accessibility_preferences").select("*").eq("child_id", child["id"]).maybe_single().execute() or None)
    pref = pref.data if pref and pref.data else {}
    acc = set(pref.get("required_accommodations") or [])
    req = AccessibilityRequirements(
        audio_support=bool(pref.get("audio_enabled")),
        short_instructions="readable_spacing" in acc or "short_instructions" in acc,
        reduced_visual_distraction=bool(pref.get("quiet_mode")),
        animations_allowed=not bool(pref.get("quiet_mode")),
        sequential_presentation="step_by_step" in (child.get("stated_content_preferences") or []))
    prefs = []
    for r in child.get("stated_content_preferences") or []:
        m = REP_MAP.get(r)
        if m and m not in prefs:
            prefs.append(m)
    return LearnerProfile(learner_id=child["id"], language=child.get("preferred_language", "fr") if child.get("preferred_language") in ("fr", "ar") else "fr",
                          accessibility_requirements=req, preferred_representations=prefs,
                          observations=["Profil dérivé des préférences saisies par le parent (modifiable)."])


def enable_for_child(db: DB, child: dict, owner_id: str, *, fictional: bool = False) -> dict:
    existing = db.table("adaptive_learners").select("*").eq("child_id", child["id"]).maybe_single().execute()
    if existing and existing.data:
        return existing.data
    p = profile_from_child(db, child)
    row = svc.create_learner(db, owner_id=owner_id, label=child["pseudonym"] + (" (fictif)" if fictional else ""), profile=p,
                             fictional=fictional, child_id=child["id"])
    svc.assign_homework(db, row, skill_id="addition_basic", operands=[7, 5], assignment_ref="HW_ADDITION_001")
    return row


def seed_adaptive_demo(db: DB, accounts: list[dict], children: list[dict]) -> None:
    pros = [a for a in accounts if a["role"] == "professional"]
    for c in children:
        row = db.table("children").select("*").eq("id", c["id"]).maybe_single().execute().data
        enable_for_child(db, row, owner_id=c["parent_id"], fictional=True)
    # Fictional consents: Lina -> pédopsychiatre, Mehdi -> ergothérapeute (revocable by the parent in the UI)
    for child, pro in zip(children[:2], pros[:2]):
        db.table("professional_access").insert({
            "child_id": child["id"], "professional_id": pro["id"], "scopes": ["progress", "profile", "control"],
            "granted_by": child["parent_id"], "status": "active", "created_at": now_iso()}).execute()
