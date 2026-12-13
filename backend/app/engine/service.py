"""Adaptive learning loop orchestration:
Response → grading → BKT → persist (atomic per learner+skill) → decision rules → plan → dual RAG → generate → validate → next exercise.
Every step's real status/latency is recorded in the decision trace (no simulated progress)."""
from __future__ import annotations

import threading
import time
import uuid
from collections import defaultdict

from app.db import DB, UniqueViolation, now_iso
from app.engine import bkt
from app.engine.controller import build_plan, build_queries
from app.engine.decision import Decision, DecisionConfig, DecisionInput, decide
from app.engine.generation import (ExerciseSpec, GeminiUnavailable, answer_for, gemini_generate, new_operands,
                                   template_generate)
from app.engine.grading import grade_answer
from app.engine.models import SKILLS, LearnerProfile
from app.engine.retrieval import default_knowledge
from app.engine.validation import validate_exercise

import os

_locks: dict[tuple[str, str], threading.Lock] = defaultdict(threading.Lock)
MAX_REGEN = 2


def bkt_params() -> bkt.BKTParams:
    return bkt.BKTParams(
        initial_mastery=float(os.getenv("BKT_P_L0", 0.30)), guess=float(os.getenv("BKT_P_G", 0.20)),
        slip=float(os.getenv("BKT_P_S", 0.10)), learn=float(os.getenv("BKT_P_T", 0.05)))


# ------------------------------------------------------------------ learners & exercises
def create_learner(db: DB, *, owner_id: str, label: str, profile: LearnerProfile, fictional: bool = True,
                   child_id: str | None = None) -> dict:
    return db.table("adaptive_learners").insert({
        "id": profile.learner_id, "owner_id": owner_id, "label": label, "is_fictional": fictional,
        "child_id": child_id, "profile": profile.model_dump(), "created_at": now_iso()}).execute().data[0]


def learner_profile(row: dict) -> LearnerProfile:
    return LearnerProfile.model_validate(row["profile"])


def initial_representation(profile: LearnerProfile) -> str:
    """Original presentation unless a HARD requirement forces another one. Soft preferences are used on adaptation."""
    return "step_sequence" if profile.accessibility_requirements.sequential_presentation else "abstract_text"


def _store_exercise(db: DB, learner_id: str, spec: ExerciseSpec, *, role: str, origin: str | None, answer: int,
                    validation: dict, plan: dict, status: str = "open") -> dict:
    row = db.table("adaptive_exercises").insert({
        "id": spec.exercise_id, "learner_id": learner_id, "skill_id": spec.skill_id, "representation": spec.representation,
        "difficulty": spec.difficulty, "operands": spec.operands, "role": role, "origin_exercise_id": origin,
        "status": status, "spec": spec.model_dump(), "validation": validation, "plan": plan,
        "provenance": spec.provenance, "created_at": now_iso()}).execute().data[0]
    # the answer key lives in a separate table, never joined into child-facing payloads
    db.table("adaptive_exercise_keys").insert({"exercise_id": spec.exercise_id, "expected_answer": str(answer)}).execute()
    return row


def assign_homework(db: DB, learner: dict, *, skill_id: str, operands: list[int], assignment_ref: str, difficulty: int = 2) -> dict:
    profile = learner_profile(learner)
    rep = initial_representation(profile)
    plan = build_plan(skill_id, assignment_ref, rep, profile)
    spec = template_generate(str(uuid.uuid4()), plan, operands, difficulty)
    val = validate_exercise(spec, plan, expected_operands=operands)
    if val["status"] != "passed":
        raise ValueError("initial homework failed validation: " + str([c for c in val["checks"] if not c["passed"]]))
    return _store_exercise(db, learner["id"], spec, role="assigned", origin=None, answer=answer_for(skill_id, operands),
                           validation=val, plan=plan.model_dump())


def child_view(ex: dict) -> dict:
    """Child-safe projection: no answer key, no mastery numbers, no validation internals."""
    s = ex["spec"]
    return {"exercise_id": ex["id"], "skill_id": ex["skill_id"], "representation": ex["representation"],
            "difficulty": ex["difficulty"], "question": s["question"], "blocks": s["blocks"], "hints": s["hints"],
            "role": ex["role"], "status": ex["status"], "pedagogical_support": s.get("pedagogical_support", False)}


def open_exercise(db: DB, learner_id: str) -> dict | None:
    rows = db.table("adaptive_exercises").select("*").eq("learner_id", learner_id).eq("status", "open").order("created_at").execute().data
    return rows[0] if rows else None


def get_controls(db: DB, learner_id: str) -> dict:
    """Professional / teacher oversight settings. Hard constraints of the profile are never weakened by them."""
    r = db.table("adaptive_controls").select("*").eq("learner_id", learner_id).maybe_single().execute()
    d = r.data if r and r.data else {}
    return {"adaptation_paused": bool(d.get("adaptation_paused")), "forced_representation": d.get("forced_representation"),
            "max_difficulty": d.get("max_difficulty"), "require_signoff": bool(d.get("require_signoff")),
            "note": d.get("note"), "updated_by": d.get("updated_by")}


# ------------------------------------------------------------------ history helpers
def _skill_attempts(db: DB, learner_id: str, skill_id: str) -> list[dict]:
    return db.table("adaptive_attempts").select("*").eq("learner_id", learner_id).eq("skill_id", skill_id).order("seq").execute().data


def get_mastery(db: DB, learner_id: str, skill_id: str) -> float | None:
    r = db.table("learner_mastery").select("*").eq("learner_id", learner_id).eq("skill_id", skill_id).maybe_single().execute()
    return r.data["mastery"] if r and r.data else None


def _streaks(history: list[dict]) -> tuple[int, int]:
    """(consecutive counted errors, trailing independent successes) over counted evidence only."""
    errs = succ = 0
    for a in reversed([h for h in history if h["counted_in_bkt"]]):
        if a["correct"]:
            break
        errs += 1
    for a in reversed([h for h in history if h["counted_in_bkt"]]):
        if not a["correct"]:
            break
        succ += 1
    return errs, succ


def _rep_stats(history: list[dict]) -> dict[str, dict]:
    st: dict[str, dict] = defaultdict(lambda: {"n": 0, "correct": 0})
    for a in history:
        if a["counted_in_bkt"]:
            st[a["representation"]]["n"] += 1
            st[a["representation"]]["correct"] += 1 if a["correct"] else 0
    return dict(st)


# ------------------------------------------------------------------ next-exercise generation
def generate_next(db: DB, learner: dict, dec: Decision, prev: dict, history: list[dict]) -> dict:
    profile = learner_profile(learner)
    kb = default_knowledge()
    steps: list[dict] = []

    def step(name, fn):
        t0 = time.perf_counter()
        try:
            out = fn()
            steps.append({"step": name, "status": "ok", "latency_ms": round((time.perf_counter() - t0) * 1000, 3)})
            return out
        except Exception as e:  # noqa: BLE001
            steps.append({"step": name, "status": "error", "error": str(e)[:160], "latency_ms": round((time.perf_counter() - t0) * 1000, 3)})
            raise

    skill = dec.target_skill_id
    same_data = dec.action in ("change_representation", "add_scaffolding")
    used = [h["operands"] for h in db.table("adaptive_exercises").select("*").eq("learner_id", learner["id"]).eq("skill_id", skill).execute().data]
    difficulty = dec.next_difficulty if skill == dec.skill_id else 1
    if same_data:
        operands = list(prev["operands"])
    else:
        operands = new_operands(skill, difficulty, seed=len(used) * 7919 + len(history), avoid=used)
    rep = dec.representation if skill == dec.skill_id else "visual_objects"  # prerequisite remediation starts concrete (CPA)
    if dec.action in ("consolidate", "increase_difficulty") and skill == dec.skill_id:
        rep = prev["representation"]
    ctl = get_controls(db, learner["id"])
    forced = ctl["forced_representation"]
    if forced and not (forced == "diagram" and profile.accessibility_requirements.reduced_visual_distraction):
        rep = forced  # professional choice; refused only when it would break a hard requirement
    plan = build_plan(skill, prev["spec"]["source_id"], rep, profile, dec)
    queries = build_queries(skill, rep, profile, dec.scaffolding_level)
    retrieval = step("retrieve_dual_rag", lambda: kb.retrieve(queries, k=3))
    snippets = [h["text"] for kbk in ("pedagogical", "accessibility") for h in retrieval[kbk]["hits"]]

    spec = report = None
    gen_log = []
    for attempt in range(MAX_REGEN + 1):
        use_llm = bool(os.getenv("GEMINI_API_KEY")) and bool(os.getenv("GEMINI_MODEL")) and attempt == 0
        eid = str(uuid.uuid4())
        try:
            if use_llm:
                spec = step("generate_gemini", lambda: gemini_generate(eid, plan, operands, difficulty, snippets))
            else:
                spec = step("generate_template", lambda: template_generate(eid, plan, operands, difficulty, snippets))
        except GeminiUnavailable as e:
            gen_log.append({"attempt": attempt, "fallback": "template", "reason": str(e)})
            spec = template_generate(eid, plan, operands, difficulty, snippets)
        report = step("validate", lambda: validate_exercise(spec, plan, expected_operands=operands))
        gen_log.append({"attempt": attempt, "provenance": spec.provenance, "validation": report["status"]})
        if report["status"] == "passed":
            break
        plan = plan.model_copy(update={"representation": "abstract_text"})  # regenerate with a prevalidated fallback
    if report["status"] != "passed":
        return {"exercise": None, "blocked": True, "steps": steps, "queries": queries, "retrieval": retrieval, "plan": plan.model_dump(),
                "validation": report, "generation_log": gen_log}
    role = {"change_representation": "representation_change", "add_scaffolding": "scaffolded", "revisit_prerequisite": "prerequisite",
            "consolidate": "equivalent", "increase_difficulty": "progression"}.get(dec.action, "equivalent")
    row = _store_exercise(db, learner["id"], spec, role=role, origin=prev["id"], answer=answer_for(skill, operands),
                          validation=report, plan=plan.model_dump(), status="pending_signoff" if ctl["require_signoff"] else "open")
    return {"exercise": row, "blocked": False, "steps": steps, "queries": queries, "retrieval": retrieval,
            "plan": plan.model_dump(), "validation": report, "generation_log": gen_log}


# ------------------------------------------------------------------ the loop
def submit_answer(db: DB, learner: dict, *, exercise_id: str, answer: str | None, idempotency_key: str,
                  hints_used: int = 0, solution_revealed: bool = False, cfg: DecisionConfig = DecisionConfig()) -> dict:
    existing = db.table("adaptive_attempts").select("*").eq("idempotency_key", idempotency_key).maybe_single().execute()
    if existing and existing.data:  # idempotent replay: nothing is recomputed or recounted
        dec = db.table("adaptation_decisions").select("*").eq("attempt_id", existing.data["id"]).maybe_single().execute()
        return {"duplicate": True, "attempt": existing.data, "decision": dec.data["decision"] if dec and dec.data else None,
                "trace": dec.data["trace"] if dec and dec.data else None, "next_exercise": None}
    ex = db.table("adaptive_exercises").select("*").eq("id", exercise_id).eq("learner_id", learner["id"]).maybe_single().execute()
    ex = ex.data if ex else None
    if not ex:
        raise LookupError("exercise_not_found")
    if ex["status"] != "open":
        raise ValueError("exercise_already_answered")
    skill = ex["skill_id"]
    ctl_now = get_controls(db, learner["id"])
    if ctl_now["max_difficulty"]:
        cfg = DecisionConfig(**{**cfg.__dict__, "max_difficulty": min(cfg.max_difficulty, int(ctl_now["max_difficulty"]))})
    key = db.table("adaptive_exercise_keys").select("*").eq("exercise_id", exercise_id).maybe_single().execute().data
    t_all = time.perf_counter()
    with _locks[(learner["id"], skill)]:  # serialises read-modify-write of mastery for this learner+skill
        t0 = time.perf_counter()
        g = grade_answer(answer, key["expected_answer"])
        grade_ms = (time.perf_counter() - t0) * 1000
        history = _skill_attempts(db, learner["id"], skill)
        params = bkt_params()
        prior = get_mastery(db, learner["id"], skill)
        first = prior is None
        if first:
            prior = params.initial_mastery
        counted = g.status == "validated" and not solution_revealed and hints_used == 0
        t0 = time.perf_counter()
        if counted:
            bt = bkt.trace_update(prior, bool(g.correct), params, is_learning_opportunity=True)
        else:
            bt = {"prior": prior, "predicted_p_correct": bkt.predict_correct(prior, params.guess, params.slip),
                  "observation_correct": g.correct, "posterior_after_evidence": prior, "learning_transition_applied": False,
                  "mastery_after": prior, "params": params.as_dict(),
                  "skipped_reason": "tentative non comptée (correction incertaine, aide utilisée ou solution révélée)"}
        bkt_ms = (time.perf_counter() - t0) * 1000
        seq = len(history) + 1
        att = {"learner_id": learner["id"], "exercise_id": exercise_id, "skill_id": skill, "seq": seq,
               "correct": g.correct, "grading_status": g.status, "representation": ex["representation"],
               "difficulty": ex["difficulty"], "hints_used": hints_used, "solution_revealed": solution_revealed,
               "counted_in_bkt": counted, "child_answer": None if answer is None else str(answer)[:40],
               "mastery_before": prior, "p_correct_predicted": bt["predicted_p_correct"], "mastery_after": bt["mastery_after"],
               "idempotency_key": idempotency_key, "created_at": now_iso()}
        try:
            att = db.table("adaptive_attempts").insert(att).execute().data[0]
        except UniqueViolation:
            return submit_answer(db, learner, exercise_id=exercise_id, answer=answer, idempotency_key=idempotency_key)
        db.table("learner_mastery").upsert({"learner_id": learner["id"], "skill_id": skill, "mastery": bt["mastery_after"],
                                            "params": params.as_dict(), "n_counted": sum(1 for h in history if h["counted_in_bkt"]) + (1 if counted else 0),
                                            "updated_at": now_iso()}, on_conflict="learner_id,skill_id").execute()
        db.table("adaptive_exercises").update({"status": "answered"}).eq("id", exercise_id).execute()
        history.append(att)
    errs, succ = _streaks(history)
    prereq = {p: get_mastery(db, learner["id"], p) for p in SKILLS.get(skill, {}).get("prerequisites", [])}
    profile = learner_profile(learner)
    t0 = time.perf_counter()
    dec = decide(DecisionInput(
        skill_id=skill, exercise_id=exercise_id, correct=g.correct, counted_as_evidence=counted, mastery_before=prior,
        mastery_after=bt["mastery_after"], consecutive_errors=errs, independent_successes=succ, attempts_on_skill=len(history),
        current_representation=ex["representation"], current_difficulty=ex["difficulty"], representation_stats=_rep_stats(history),
        prerequisite_mastery=prereq, assisted=hints_used > 0, solution_revealed=solution_revealed), profile, cfg)
    decide_ms = (time.perf_counter() - t0) * 1000
    nxt = {"exercise": None, "blocked": False, "steps": [], "queries": None, "retrieval": None, "plan": None, "validation": None, "generation_log": []}
    paused = ctl_now["adaptation_paused"]
    if dec.action not in ("request_teacher_review", "mastery_reached") and not paused:
        nxt = generate_next(db, learner, dec, ex, history)
    trace = {
        "pipeline": [
            {"step": "observe", "status": "ok", "detail": {"answer_given": att["child_answer"], "exercise": ex["spec"]["question"]}},
            {"step": "grade", "status": "ok", "latency_ms": round(grade_ms, 3), "detail": {"method": g.method, "status": g.status, "correct": g.correct, "note": g.detail}},
            {"step": "estimate_bkt", "status": "ok", "latency_ms": round(bkt_ms, 3), "detail": bt},
            {"step": "decide_rules", "status": "ok", "latency_ms": round(decide_ms, 3), "detail": {"rule_id": dec.rule_id, "action": dec.action}},
            *[{"step": s["step"], "status": s["status"], "latency_ms": s.get("latency_ms")} for s in nxt["steps"]],
        ],
        "bkt": bt, "decision_inputs": dec.inputs, "queries": nxt["queries"], "retrieval": nxt["retrieval"], "plan": nxt["plan"],
        "validation": nxt["validation"], "generation_log": nxt["generation_log"], "blocked": nxt["blocked"],
        "total_latency_ms": round((time.perf_counter() - t_all) * 1000, 3), "first_observation_for_skill": first,
        "controls_applied": ctl_now, "paused_by_control": paused,
    }
    db.table("adaptation_decisions").insert({"learner_id": learner["id"], "attempt_id": att["id"], "action": dec.action,
                                             "rule_id": dec.rule_id, "decision": dec.as_dict(), "trace": trace,
                                             "next_exercise_id": nxt["exercise"]["id"] if nxt["exercise"] else None,
                                             "created_at": now_iso()}).execute()
    return {"duplicate": False, "attempt": att, "grading": {"status": g.status, "correct": g.correct},
            "decision": dec.as_dict(), "trace": trace, "next_exercise": nxt["exercise"]}


def mastery_history(db: DB, learner_id: str, skill_id: str) -> dict:
    atts = _skill_attempts(db, learner_id, skill_id)
    p = bkt_params()
    pts = [{"seq": 0, "mastery": p.initial_mastery, "label": "hypothèse initiale P(L0)"}]
    pts += [{"seq": a["seq"], "mastery": a["mastery_after"], "correct": a["correct"], "counted": a["counted_in_bkt"],
             "representation": a["representation"], "predicted_p_correct": a["p_correct_predicted"]} for a in atts]
    return {"skill_id": skill_id, "params": p.as_dict(), "params_note": "Paramètres illustratifs, non calibrés sur notre population.", "points": pts}
