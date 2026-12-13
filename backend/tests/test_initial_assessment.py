"""Initial educational assessment v2 — acceptance tests (API + engine + profile + reports)."""
from __future__ import annotations

import random

import pytest
from fastapi.testclient import TestClient

from app.db import InMemoryDB, get_db
from app.integrations.ai_client import AIServiceError, get_ai_service
from app.integrations.demo_fixtures import DemoAIService
from app.main import app
from app.security.auth import CurrentUser, get_current_user
from app.services.assessment import bank, engine
from app.services.assessment.profile import build_profile
from app.services.assessment.report import render_report_html

PARENT = CurrentUser(id="p1", role="parent", display_name="Parent Démo", locale="fr", email="p@demo.tn")
OTHER_PARENT = CurrentUser(id="p2", role="parent", display_name="Autre", locale="fr", email="o@demo.tn")
TEACHER = CurrentUser(id="t1", role="teacher", display_name="Enseignante", locale="fr", email="t@demo.tn")
CHILD = "c1"


class FailingAI(DemoAIService):
    def summarize_observations(self, *a, **k):
        raise AIServiceError("ai_unavailable", "service down")

    def recommend(self, *a, **k):
        raise AIServiceError("ai_unavailable", "service down")


def _db() -> InMemoryDB:
    db = InMemoryDB()
    for u in (PARENT, OTHER_PARENT, TEACHER):
        db.table("profiles").insert({"id": u.id, "role": u.role, "display_name": u.display_name, "locale": "fr"}).execute()
    db.table("children").insert({"id": CHILD, "parent_id": PARENT.id, "pseudonym": "Yasmine (fictive)", "age": 8, "grade": "3e année primaire",
                                 "preferred_language": "fr", "interests": ["animaux"]}).execute()
    db.table("classrooms").insert({"id": "k1", "teacher_id": TEACHER.id, "name": "3A"}).execute()
    db.table("classroom_memberships").insert({"classroom_id": "k1", "child_id": CHILD, "status": "active"}).execute()
    return db


@pytest.fixture
def env():
    db = _db()
    state = {"user": PARENT, "ai": DemoAIService()}
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: state["user"]
    app.dependency_overrides[get_ai_service] = lambda: state["ai"]
    yield TestClient(app), db, state
    app.dependency_overrides.clear()


QUESTIONNAIRE = {
    "context": {"pseudonym": "Yasmine (fictive)", "age": 8, "grade": "3e année primaire", "preferred_language": "fr",
                "subjects": ["math", "reading"], "diagnosis": "Dyslexie (diagnostic externe)", "existing_accommodations": ["Consignes lues à voix haute"]},
    "school_difficulties": ["reading_instructions", "math"], "difficulty_note": "Les longues consignes de maths la bloquent.",
    "strengths": {"interests": ["animaux", "histoires illustrées"], "independent_activities": "Range ses jouets seule."},
    "accessibility": ["short_instructions", "extra_time", "breaks"],
    "autonomy": {"schoolbag": "with_help"}, "priorities": ["math_understanding", "homework_independence"],
}


def _expected(db, sid):
    return db.table("assessment_sessions").select("*").eq("id", sid).maybe_single().execute().data["current_activity"]["expected"]


def _answer_for(game, exp, correct=True):
    if "choice" in exp:
        return {"choice": exp["choice"] if correct else "wrong"}
    if "count" in exp:
        return {"count": exp["count"] if correct else exp["count"] + 1}
    if "sequence" in exp:
        seq = list(exp["sequence"])
        return {"sequence": seq if correct else list(reversed(seq))}
    if "selected" in exp:
        return {"selected": exp["selected"] if correct else exp["selected"][:1]}
    if "pairs" in exp:
        return {"pairs_found": exp["pairs"] if correct else 0, "flips": 10}
    return {}


def _start(client):
    r = client.put(f"/api/initial-assessment/children/{CHILD}/questionnaire", json={"current_step": 7, "completed": True, "answers": QUESTIONNAIRE})
    assert r.status_code == 200, r.text
    r = client.post("/api/initial-assessment/sessions", json={"child_id": CHILD})
    assert r.status_code == 201, r.text
    return r.json()["session"]["id"]


def _play(client, db, sid, policy, max_steps=30):
    """policy(activity) -> (answer|None, outcome, assistance)"""
    seen = []
    for i in range(max_steps):
        r = client.post(f"/api/initial-assessment/sessions/{sid}/next", json={})
        assert r.status_code == 200, r.text
        body = r.json()
        if body["decision"]["action"] != "present":
            return seen, body["decision"]
        act = body["activity"]
        assert "expected" not in act and "expected" not in str(act["public"]).lower().replace("expected_length", "")
        exp = _expected(db, sid)
        answer, outcome, assistance = policy(act, exp)
        r = client.post(f"/api/initial-assessment/sessions/{sid}/observations", json={
            "activity_id": act["activity_id"], "answer": answer, "outcome": outcome, "assistance_level": assistance,
            "idempotency_key": f"k-{sid}-{i}", "response_ms": 20000})
        assert r.status_code == 200, r.text
        seen.append((act, r.json()))
    return seen, None


def demo_policy(act, exp):
    """Fictional demo child: needs clarification on written maths, independent with illustrations/objects."""
    if act["game"] == "math_task":
        if act["format"] == "text":
            return _answer_for(act["game"], exp, True), "answered", "clarification"
        return _answer_for(act["game"], exp, True), "answered", "none"
    return _answer_for(act["game"], exp, True), "answered", "none"


def test_full_journey_profile_reports_and_integration(env):
    client, db, state = env
    sid = _start(client)
    seen, final = _play(client, db, sid, demo_policy)
    assert final["action"] == "complete"
    games = [a["game"] for a, _ in seen]
    for g in ("find_object", "sequence_recall", "shape_match", "schoolbag", "connect_stars", "math_task"):
        assert g in games
    fmts = [a["format"] for a, _ in seen if a["game"] == "math_task"]
    assert fmts[0] == "text" and fmts[1] == "illustration"          # objective preserved, format changed after assisted text
    assert len(set(fmts)) >= 3
    # numbers differ between comparable tasks (no identical repeated question)
    instr = [a["public"]["instruction"] for a, _ in seen if a["game"] == "math_task"]
    assert len(set(instr)) == len(instr)

    r = client.post(f"/api/initial-assessment/sessions/{sid}/complete", json={"parent_observation": "Très motivée."})
    assert r.status_code == 200, r.text
    out = r.json()
    prof = out["baseline"]["profile"]
    assert prof["adaptation_hints"]["suggested_representation"] in ("diagram", "objects")
    assert any(h["code"] in ("visual_supports", "concrete_objects") for h in prof["helpful_accommodations"])
    for rec in prof["recommendations"]["school"] + prof["recommendations"]["home"]:
        assert rec["evidence_text"]["fr"] and rec["limitation"]["fr"]
    assert "Dyslexie" not in str(prof)                                # diagnosis never in the profile
    assert out["recommendation"] is not None                           # existing Adaptive Engine contract called

    # Adaptive Engine consumes the profile
    from app.services.generation_service import child_context, observation_summaries
    child = db.table("children").select("*").eq("id", CHILD).maybe_single().execute().data
    ctx = child_context(db, child)
    assert ctx.learning_profile.get("suggested_representation") == prof["adaptation_hints"]["suggested_representation"]
    assert any(o.representation in ("diagram", "objects") for o in observation_summaries(db, CHILD))

    # Reports FR/AR (HTML always; PDF via Chromium)
    for lang in ("fr", "ar"):
        r = client.get(f"/api/initial-assessment/children/{CHILD}/report-preview", params={"language": lang})
        assert r.status_code == 200
        assert ("Compte rendu d&#x27;évaluation pédagogique initiale" if lang == "fr" else "تقرير التقييم التعليمي الأولي") in r.text
        assert "Dyslexie" not in r.text
    r = client.post(f"/api/initial-assessment/children/{CHILD}/reports", json={"report_type": "parent_full", "language": "ar"})
    if r.status_code == 503:
        pytest.skip("Chromium unavailable")
    assert r.status_code == 201, r.text
    rid = r.json()["id"]
    assert "storage_path" not in r.json()
    pdf = client.get(f"/api/initial-assessment/reports/{rid}/pdf")
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")

    # Unauthorised access: other parent, teacher without sharing
    state["user"] = OTHER_PARENT
    assert client.get(f"/api/initial-assessment/reports/{rid}/pdf").status_code == 404
    assert client.get(f"/api/initial-assessment/children/{CHILD}/learning-profile").status_code == 404
    state["user"] = TEACHER
    assert client.get(f"/api/initial-assessment/reports/{rid}/pdf").status_code == 404
    assert client.get(f"/api/initial-assessment/children/{CHILD}/teacher-summary").json() == {"shared": False}

    # Parent authorises the teacher summary only
    state["user"] = PARENT
    client.put(f"/api/initial-assessment/children/{CHILD}/report-sharing", json={"share_teacher_summary": True,
                                                                                 "sections": ["strengths", "objectives", "accommodations", "classroom"]})
    r = client.post(f"/api/initial-assessment/children/{CHILD}/reports", json={"report_type": "teacher_summary", "language": "fr"})
    tid = r.json()["id"]
    state["user"] = TEACHER
    summ = client.get(f"/api/initial-assessment/children/{CHILD}/teacher-summary").json()
    assert summ["shared"] and summ["format_observations"] == []        # representations not authorised
    assert "Dyslexie" not in str(summ) and "Très motivée" not in str(summ)
    assert client.get(f"/api/initial-assessment/reports/{tid}/pdf").status_code == 200
    assert client.get(f"/api/initial-assessment/reports/{rid}/pdf").status_code == 404   # full parent report stays private

    # Later homework updates CURRENT profile, baseline unchanged
    state["user"] = PARENT
    base_before = db.table("individual_learning_profiles").select("*").eq("kind", "initial_baseline").execute().data[0]["profile"]
    from app.services.feedback_service import record_confirmed_attempt
    record_confirmed_attempt(db, DemoAIService(), child=child, concept_id="addition_whole", representation="accessible_text", difficulty=1,
                             child_answer="8", is_correct=True, assistance="independent", completion_mode="paper", answer_source="adult_entry",
                             confirmed_by=PARENT.id, confirmed_role="parent", observation=None, idempotency_key="hw-1", generate_next=False)
    lp = client.get(f"/api/initial-assessment/children/{CHILD}/learning-profile").json()
    assert lp["current"]["profile"]["homework_observations"] == 1
    assert lp["baseline"]["profile"] == base_before
    assert any(f["source"] == "homework" for f in lp["current"]["profile"]["format_observations"])


def test_skips_are_not_failures_and_break_suggested(env):
    client, db, _ = env
    sid = _start(client)
    seen, final = _play(client, db, sid, lambda a, e: (None, "skipped", "none"), max_steps=3)
    r = client.post(f"/api/initial-assessment/sessions/{sid}/next", json={})
    assert r.json()["decision"]["action"] == "suggest_break"
    obs = db.table("assessment_observations").select("*").execute().data
    assert all(o["completion_status"] == "skipped" and o["is_correct"] is None for o in obs)
    r = client.post(f"/api/initial-assessment/sessions/{sid}/next", json={"continue_after_break": True})
    assert r.json()["decision"]["action"] == "present"
    prof = build_profile(child={"id": CHILD}, session=None, obs=obs, questionnaire=QUESTIONNAIRE, prefs={})
    assert prof["difficulties"] == []                                  # skipped ≠ difficulty


def test_pause_resume_keeps_same_activity_and_duplicate_submission(env):
    client, db, _ = env
    sid = _start(client)
    a1 = client.post(f"/api/initial-assessment/sessions/{sid}/next", json={}).json()["activity"]
    client.post(f"/api/initial-assessment/sessions/{sid}/pause")
    r = client.post("/api/initial-assessment/sessions", json={"child_id": CHILD})
    assert r.json()["resumed"] is True and r.json()["session"]["status"] == "in_progress"
    a2 = client.post(f"/api/initial-assessment/sessions/{sid}/next", json={}).json()["activity"]
    assert a1["activity_id"] == a2["activity_id"]
    exp = _expected(db, sid)
    body = {"activity_id": a2["activity_id"], "answer": _answer_for(a2["game"], exp), "idempotency_key": "dup-key-1"}
    r1 = client.post(f"/api/initial-assessment/sessions/{sid}/observations", json=body)
    r2 = client.post(f"/api/initial-assessment/sessions/{sid}/observations", json=body)
    assert r1.json()["duplicate"] is False and r2.json()["duplicate"] is True
    assert len(db.table("assessment_observations").select("*").execute().data) == 1
    assert "expected_response" not in r1.json()["observation"]


def test_adult_answer_not_counted_as_independent_success(env):
    client, db, _ = env
    sid = _start(client)
    act = client.post(f"/api/initial-assessment/sessions/{sid}/next", json={}).json()["activity"]
    exp = _expected(db, sid)
    r = client.post(f"/api/initial-assessment/sessions/{sid}/observations", json={
        "activity_id": act["activity_id"], "answer": _answer_for(act["game"], exp), "assistance_level": "adult_answer", "idempotency_key": "adult-1"})
    o = r.json()["observation"]
    assert o["completion_status"] == "answer_supplied_by_adult" and o["is_correct"] is True
    prof = build_profile(child={"id": CHILD}, session=None, obs=db.table("assessment_observations").select("*").execute().data,
                         questionnaire={}, prefs={})
    assert not [s for s in prof["strengths"] if s["source"] == "observed"]
    assert any(lm["code"] == "limit.adult_answers" for lm in prof["limitations"])


def test_easier_entry_after_difficulty_and_ai_unavailable(env):
    client, db, state = env
    state["ai"] = FailingAI()
    sid = _start(client)
    a = client.post(f"/api/initial-assessment/sessions/{sid}/next", json={}).json()["activity"]
    client.post(f"/api/initial-assessment/sessions/{sid}/observations", json={"activity_id": a["activity_id"], "answer": {"choice": "nope"}, "idempotency_key": "easier-1"})
    d = client.post(f"/api/initial-assessment/sessions/{sid}/next", json={}).json()
    assert d["activity"]["game"] == a["game"] and d["decision"]["reason_code"] in ("comparable_observation", "easier_entry")
    r = client.post(f"/api/initial-assessment/sessions/{sid}/complete", json={})
    assert r.status_code == 200 and r.json()["ai_error"]["code"] == "ai_unavailable"
    assert r.json()["baseline"]["profile"]["recommendations"]["home"]            # usable without AI


def test_audio_not_proposed_with_hearing_accommodation_and_mixed_math_arabic():
    q = {**QUESTIONNAIRE, "accessibility": ["hearing_accommodation"]}
    obs = []
    rng = random.Random(1)
    for _ in range(6):
        d = engine.decide_next(obs=obs, questionnaire=q, prefs={}, age=9, active_seconds=0)
        if d.action != "present":
            break
        obs.append({"id": str(len(obs)), "world_id": d.world, "activity_type": d.game, "presentation_format": d.format or "game",
                    "difficulty": d.difficulty, "completion_status": "completed_independently", "is_correct": True, "details": {}})
    fmts = []
    while True:
        d = engine.decide_next(obs=obs, questionnaire=q, prefs={}, age=9, active_seconds=0)
        if d.action != "present":
            break
        fmts.append(d.format)
        obs.append({"id": str(len(obs)), "world_id": d.world, "activity_type": d.game, "presentation_format": d.format or "game",
                    "difficulty": d.difficulty, "completion_status": "completed_after_clarification", "is_correct": True, "details": {}})
    assert "audio" not in fmts
    gen = bank.generate("math_task", 2, {"lang": "ar", "age": 9, "interests": []}, rng, fmt="text")
    assert any("؀" <= ch <= "ۿ" for ch in gen["public"]["instruction"])
    prof = build_profile(child={"id": "x", "pseudonym": "سلمى", "age": 9}, session=None, obs=[], questionnaire={}, prefs={})
    html = render_report_html(prof, lang="ar", generated_at="2026-12-13")
    assert 'dir="rtl"' in html and "تقرير التقييم التعليمي الأولي" in html


def test_conflicting_and_limited_evidence_stays_provisional():
    obs = [{"id": "1", "world_id": "treasure", "activity_type": "math_task", "presentation_format": "text", "difficulty": 1,
            "completion_status": "completed_after_clarification", "is_correct": True, "details": {"concept_id": "addition_whole"}},
           {"id": "2", "world_id": "treasure", "activity_type": "math_task", "presentation_format": "illustration", "difficulty": 1,
            "completion_status": "completed_independently", "is_correct": True, "details": {"concept_id": "addition_whole"}},
           {"id": "3", "world_id": "treasure", "activity_type": "math_task", "presentation_format": "manipulation", "difficulty": 1,
            "completion_status": "completed_independently", "is_correct": False, "details": {"concept_id": "addition_whole"}}]
    prof = build_profile(child={"id": "x"}, session=None, obs=obs, questionnaire={}, prefs={})
    assert prof["adaptation_hints"]["suggested_representation"] is None    # one success is not enough to declare a format superior
    assert prof["adaptation_hints"]["evidence_strength"] == "to_explore"


def test_expected_answers_never_in_state(env):
    client, db, _ = env
    sid = _start(client)
    client.post(f"/api/initial-assessment/sessions/{sid}/next", json={})
    st = client.get(f"/api/initial-assessment/sessions/{sid}").json()
    assert "expected" not in st["current_activity"] and "current_activity" not in st["session"]
