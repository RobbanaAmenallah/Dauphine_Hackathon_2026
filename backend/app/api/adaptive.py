"""Adaptive learning API (/api/adaptive/*). Adults only (teacher / parent); the answer key is never returned."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field

from app.db import DB, get_db
from app.engine import service as svc
from app.engine.models import SKILLS, AccessibilityRequirements, DisplayPreferences, LearnerProfile
from app.engine.retrieval import default_knowledge
from app.security.auth import CurrentUser, get_current_user
from app.security.authz import assert_child_access, audit, not_found, require_role

router = APIRouter(prefix="/api/adaptive", tags=["adaptive"])

DEMO_PROFILES = [
    {"label": "Adam (fictif)", "needs": "supports concrets",
     "profile": dict(preferred_representations=["visual_objects", "diagram"],
                     accessibility_requirements=dict(short_instructions=True), observations=["Profil fictif de démonstration"])},
    {"label": "Lina (fictive)", "needs": "audio + texte aéré",
     "profile": dict(preferred_representations=["abstract_text"], accessibility_requirements=dict(audio_support=True, short_instructions=True),
                     display_preferences=dict(font_size="large", line_spacing=1.8), observations=["Profil fictif de démonstration"])},
    {"label": "Youssef (fictif)", "needs": "présentation séquentielle",
     "profile": dict(preferred_representations=["step_sequence"],
                     accessibility_requirements=dict(sequential_presentation=True, reduced_visual_distraction=True, animations_allowed=False),
                     observations=["Profil fictif de démonstration"])},
]


def active_pro_access(db: DB, user: CurrentUser, child_id: str | None, scope: str = "progress") -> bool:
    if user.role != "professional" or not child_id:
        return False
    rows = db.table("professional_access").select("*").eq("child_id", child_id).eq("professional_id", user.id).eq("status", "active").execute().data
    return any(scope in r["scopes"] for r in rows)


def resolve_learner(db: DB, user: CurrentUser, learner_id: str, *, allow_pro: bool = False) -> dict:
    res = db.table("adaptive_learners").select("*").eq("id", learner_id).maybe_single().execute()
    row = res.data if res else None
    if not row:
        raise not_found("Apprenant")
    if user.role == "professional":  # read-only, consent-gated, never answers exercises
        if allow_pro and active_pro_access(db, user, row.get("child_id")):
            return row
        raise not_found("Apprenant")
    if row["owner_id"] == user.id:
        return row
    if row.get("child_id"):
        assert_child_access(db, user, row["child_id"])  # raises 404 for anyone without rights
        return row
    raise not_found("Apprenant")


class SubmitBody(BaseModel):
    exercise_id: str
    answer: str | None = Field(default=None, max_length=40)
    idempotency_key: str = Field(min_length=8, max_length=80)
    hints_used: int = Field(default=0, ge=0, le=10)
    solution_revealed: bool = False


class ProfileBody(BaseModel):
    accessibility_requirements: AccessibilityRequirements
    preferred_representations: list[str] = []
    display_preferences: DisplayPreferences = DisplayPreferences()


@router.post("/demo/setup")
def demo_setup(user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    """Creates (idempotently per teacher) three FICTIONAL learners with the homework '7 + 5 = ?'. Real pipeline afterwards."""
    require_role(user, "teacher")
    existing = [r for r in db.table("adaptive_learners").select("*").eq("owner_id", user.id).eq("is_fictional", True).execute().data if not r.get("child_id")]
    if existing:
        return {"learners": [_summary(db, l) for l in existing], "created": False}
    import uuid
    out = []
    for d in DEMO_PROFILES:
        lid = str(uuid.uuid4())
        p = LearnerProfile.model_validate({"learner_id": lid, "language": "fr", **d["profile"]})
        row = svc.create_learner(db, owner_id=user.id, label=d["label"], profile=p)
        svc.assign_homework(db, row, skill_id="addition_basic", operands=[7, 5], assignment_ref="HW_ADDITION_001")
        out.append(_summary(db, row))
    audit(db, user.id, "adaptive.demo_setup", "adaptive_learners", None, {"count": len(out)})
    return {"learners": out, "created": True}


def _summary(db: DB, row: dict) -> dict:
    ex = svc.open_exercise(db, row["id"])
    m = db.table("learner_mastery").select("*").eq("learner_id", row["id"]).execute().data
    return {"learner_id": row["id"], "label": row["label"], "is_fictional": row["is_fictional"], "profile": row["profile"],
            "open_exercise": svc.child_view(ex) if ex else None, "mastery": {r["skill_id"]: r["mastery"] for r in m},
            "child_id": row.get("child_id"), "controls": svc.get_controls(db, row["id"])}


def visible_learners(db: DB, user: CurrentUser) -> list[dict]:
    """Owned learners + learners of children the user may access (parent of child / teacher of the child's class)."""
    from app.security.authz import is_parent_of, is_teacher_of
    out = []
    for r in db.table("adaptive_learners").select("*").execute().data:
        if r["owner_id"] == user.id:
            out.append(r)
        elif r.get("child_id"):
            ch = db.table("children").select("*").eq("id", r["child_id"]).maybe_single().execute().data
            if ch and (is_parent_of(db, user, ch) or is_teacher_of(db, user, ch["id"])):
                out.append(r)
    return out


@router.get("/learners")
def list_learners(user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    rows = visible_learners(db, user)
    return {"learners": [_summary(db, r) for r in rows]}


@router.get("/learners/{learner_id}/exercise")
def current_exercise(learner_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    row = resolve_learner(db, user, learner_id)
    ex = svc.open_exercise(db, row["id"])
    return {"exercise": svc.child_view(ex) if ex else None, "display": row["profile"]["display_preferences"],
            "requirements": row["profile"]["accessibility_requirements"]}


@router.put("/learners/{learner_id}/profile")
def update_profile(learner_id: str, body: ProfileBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    row = resolve_learner(db, user, learner_id)
    p = svc.learner_profile(row)
    new = p.model_copy(update={"accessibility_requirements": body.accessibility_requirements,
                               "preferred_representations": body.preferred_representations,
                               "display_preferences": body.display_preferences, "profile_version": p.profile_version + 1})
    db.table("adaptive_learners").update({"profile": new.model_dump()}).eq("id", learner_id).execute()
    audit(db, user.id, "adaptive.profile_updated", "adaptive_learners", learner_id, {"version": new.profile_version})
    return {"profile": new.model_dump()}


@router.post("/learners/{learner_id}/answer")
def submit(learner_id: str, body: SubmitBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    row = resolve_learner(db, user, learner_id)
    try:
        res = svc.submit_answer(db, row, exercise_id=body.exercise_id, answer=body.answer, idempotency_key=body.idempotency_key,
                                hints_used=body.hints_used, solution_revealed=body.solution_revealed)
    except LookupError:
        raise not_found("Exercice")
    except ValueError as e:
        raise HTTPException(409, detail={"code": str(e), "message": "Cet exercice a déjà reçu une réponse."})
    audit(db, user.id, "adaptive.answer", "adaptive_attempts", res["attempt"]["id"], {"duplicate": res["duplicate"]})
    nxt = svc.child_view(res["next_exercise"]) if res["next_exercise"] else None
    d = res["decision"] or {}
    return {"duplicate": res["duplicate"], "grading": res.get("grading"), "next_exercise": nxt,
            "feedback": _feedback(res.get("grading"), d.get("action")), "decision": d, "trace": res["trace"]}


def _feedback(grading: dict | None, action: str | None) -> str:
    if not grading or grading["correct"] is None:
        return "Merci ! Ton enseignant va regarder ta réponse."
    if grading["correct"]:
        return "Bravo, bien joué !" if action != "increase_difficulty" else "Super ! On essaie un peu plus difficile."
    return {"change_representation": "Essayons autrement, avec une nouvelle façon de voir l'exercice.",
            "add_scaffolding": "Pas de souci, on le fait étape par étape avec de l'aide.",
            "revisit_prerequisite": "Reprenons une activité plus simple pour mieux avancer."}.get(action or "", "Essayons encore ensemble.")


@router.get("/learners/{learner_id}/mastery/{skill_id}")
def mastery(learner_id: str, skill_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    resolve_learner(db, user, learner_id, allow_pro=True)
    if skill_id not in SKILLS:
        raise not_found("Compétence")
    return svc.mastery_history(db, learner_id, skill_id)


@router.get("/learners/{learner_id}/decisions")
def decisions(learner_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    resolve_learner(db, user, learner_id, allow_pro=True)
    rows = db.table("adaptation_decisions").select("*").eq("learner_id", learner_id).order("created_at").execute().data
    return {"decisions": [{"attempt_id": r["attempt_id"], "action": r["action"], "rule_id": r["rule_id"], "decision": r["decision"],
                           "trace": r["trace"], "created_at": r["created_at"]} for r in rows]}


@router.get("/class/matrix")
def class_matrix(user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    """Learners × skills mastery matrix from persisted BKT rows only."""
    require_role(user, "teacher")
    rows = visible_learners(db, user)
    out = []
    for r in rows:
        m = {x["skill_id"]: x["mastery"] for x in db.table("learner_mastery").select("*").eq("learner_id", r["id"]).execute().data}
        out.append({"learner_id": r["id"], "label": r["label"], "mastery": m})
    return {"skills": list(SKILLS), "rows": out,
            "note": "Estimations probabilistes BKT (paramètres non calibrés) — ni notes scolaires ni diagnostics."}


@router.get("/knowledge/search")
def knowledge_search(q: str, kb: str = "accessibility", k: int = 3, user: CurrentUser = Depends(get_current_user)):
    """RAG inspector: real retrieval with real similarity scores and sources."""
    require_role(user, "teacher")
    coll = default_knowledge().pedagogical if kb == "pedagogical" else default_knowledge().accessibility
    return coll.search(q[:300], max(1, min(k, 5)))


@router.get("/evaluation")
def evaluation(user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    """Measured metrics only; reports 'insufficient_data' instead of inventing numbers."""
    from app.engine.evaluation import bkt_evaluation, rag_functional_eval
    require_role(user, "teacher")
    owned = [r["id"] for r in visible_learners(db, user)]
    atts = [a for lid in owned for a in db.table("adaptive_attempts").select("*").eq("learner_id", lid).execute().data]
    decs = [d for lid in owned for d in db.table("adaptation_decisions").select("*").eq("learner_id", lid).execute().data]
    lat = [d["trace"]["total_latency_ms"] for d in decs]
    return {"bkt": bkt_evaluation(atts), "rag": rag_functional_eval(default_knowledge()),
            "system": {"decisions": len(decs), "loop_latency_ms_mean": round(sum(lat) / len(lat), 3) if lat else None,
                       "validation_failures": sum(1 for d in decs if d["trace"]["validation"] and d["trace"]["validation"]["status"] != "passed")},
            "not_evaluated": ["faithfulness", "teacher_acceptance_rate", "ablation_A_to_E", "calibration"]}


@router.post("/children/{child_id}/enable")
def enable_child(child_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    """Parent or teacher activates the adaptive module for a real child (profile derived from the child's saved preferences)."""
    from app.engine.seed import enable_for_child
    child = assert_child_access(db, user, child_id)
    row = enable_for_child(db, child, owner_id=user.id)
    audit(db, user.id, "adaptive.enabled", "adaptive_learners", row["id"], {})
    return _summary(db, row)


# ------------------------------------------------------------------ child's own session (identifier + PIN)
def _child_learner(db: DB, authorization: str | None) -> dict:
    from app.api.child_accounts import _session_child
    cid = _session_child(db, authorization)
    r = db.table("adaptive_learners").select("*").eq("child_id", cid).maybe_single().execute()
    if not r or not r.data:
        raise not_found("Apprentissage")
    return r.data


class ChildAnswerBody(BaseModel):
    exercise_id: str
    answer: str | None = Field(default=None, max_length=40)
    idempotency_key: str = Field(min_length=8, max_length=80)
    hints_used: int = Field(default=0, ge=0, le=10)


@router.get("/child/exercise")
def child_exercise(authorization: str | None = Header(default=None), db: DB = Depends(get_db)):
    row = _child_learner(db, authorization)
    ex = svc.open_exercise(db, row["id"])
    return {"exercise": svc.child_view(ex) if ex else None, "display": row["profile"]["display_preferences"],
            "requirements": row["profile"]["accessibility_requirements"],
            "paused": svc.get_controls(db, row["id"])["adaptation_paused"]}


@router.post("/child/answer")
def child_answer(body: ChildAnswerBody, authorization: str | None = Header(default=None), db: DB = Depends(get_db)):
    """Child-safe: no mastery value, no decision internals, no answer key — only encouraging feedback and the next exercise."""
    row = _child_learner(db, authorization)
    try:
        res = svc.submit_answer(db, row, exercise_id=body.exercise_id, answer=body.answer, idempotency_key=body.idempotency_key,
                                hints_used=body.hints_used, solution_revealed=False)
    except LookupError:
        raise not_found("Exercice")
    except ValueError:
        raise HTTPException(409, detail={"code": "exercise_already_answered", "message": "Cet exercice a déjà reçu une réponse."})
    d = res["decision"] or {}
    return {"feedback": _feedback(res.get("grading"), d.get("action")),
            "next_exercise": svc.child_view(res["next_exercise"]) if res["next_exercise"] else None}
