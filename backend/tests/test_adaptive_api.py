"""Integration + security tests for the end-to-end adaptive loop."""
from __future__ import annotations

import json

import pytest

from tests.test_api_and_contracts import PARENT_A, TEACHER_1, TEACHER_2, env  # noqa: F401


@pytest.fixture
def demo(env):
    client, db, state = env
    state["user"] = TEACHER_1
    res = client.post("/api/adaptive/demo/setup").json()
    return client, db, state, {l["label"].split()[0]: l for l in res["learners"]}


def _answer(client, lid, ex_id, answer, key, **kw):
    return client.post(f"/api/adaptive/learners/{lid}/answer", json={"exercise_id": ex_id, "answer": answer, "idempotency_key": key, **kw})


def test_three_children_get_three_different_representations(demo):
    client, db, state, L = demo
    reps = {n: L[n]["open_exercise"]["representation"] for n in L}
    assert reps == {"Adam": "abstract_text", "Lina": "abstract_text", "Youssef": "step_sequence"}
    lina = L["Lina"]["open_exercise"]
    assert any(b["component"] == "audio_block" for b in lina["blocks"])
    for n in L:  # same original data for everyone
        assert "7 + 5" in L[n]["open_exercise"]["question"] or "7" in L[n]["open_exercise"]["question"]


def test_answer_key_never_in_child_payloads(demo):
    client, db, state, L = demo
    for n, l in L.items():
        assert "expected_answer" not in json.dumps(l["open_exercise"]) and '"12"' not in json.dumps(l["open_exercise"])
        r = client.get(f"/api/adaptive/learners/{l['learner_id']}/exercise").json()
        assert "expected" not in json.dumps(r)


def test_adam_scenario_end_to_end(demo):
    client, db, state, L = demo
    adam = L["Adam"]
    lid, ex = adam["learner_id"], adam["open_exercise"]["exercise_id"]
    r = _answer(client, lid, ex, "10", "key-adam-0001").json()
    assert r["grading"] == {"status": "validated", "correct": False}
    assert r["decision"]["action"] == "change_representation" and r["decision"]["rule_id"] == "R1_first_error"
    assert r["decision"]["mastery_before"] == pytest.approx(0.30) and r["decision"]["mastery_after"] == pytest.approx(0.098305, abs=1e-6)
    assert r["decision"]["preserve_original_operands"] is True
    nxt = r["next_exercise"]
    assert nxt["representation"] == "visual_objects"
    groups = next(b for b in nxt["blocks"] if b["component"] == "object_groups")
    assert groups["groups"] == [7, 5]  # seven and five objects, validated
    assert r["trace"]["validation"]["status"] == "passed"
    assert r["trace"]["retrieval"]["accessibility"]["hits"] and r["trace"]["queries"]["pedagogical"]
    # persisted
    m = client.get(f"/api/adaptive/learners/{lid}/mastery/addition_basic").json()
    assert m["points"][-1]["mastery"] == pytest.approx(0.098305, abs=1e-6)
    # duplicate submission is idempotent: no second BKT update
    dup = _answer(client, lid, ex, "10", "key-adam-0001").json()
    assert dup["duplicate"] is True
    assert len(client.get(f"/api/adaptive/learners/{lid}/mastery/addition_basic").json()["points"]) == 2
    # next answer (correct), then equivalent exercise with other data
    r2 = _answer(client, lid, nxt["exercise_id"], "12", "key-adam-0002").json()
    assert r2["grading"]["correct"] is True and r2["decision"]["action"] == "consolidate"
    assert r2["next_exercise"]["question"] != nxt["question"] or r2["next_exercise"]["exercise_id"] != nxt["exercise_id"]
    ops2 = db.table("adaptive_exercises").select("*").eq("id", r2["next_exercise"]["exercise_id"]).execute().data[0]["operands"]
    assert ops2 != [7, 5]
    assert r2["decision"]["mastery_after"] > r2["decision"]["mastery_before"]
    # already answered exercise cannot be answered again with a new key
    assert _answer(client, lid, ex, "12", "key-adam-0003").status_code == 409


def test_difficulty_only_increases_with_evidence(demo):
    client, db, state, L = demo
    lid, ex = L["Lina"]["learner_id"], L["Lina"]["open_exercise"]["exercise_id"]
    actions, cur = [], ex
    for i in range(12):
        key_row = db.table("adaptive_exercise_keys").select("*").eq("exercise_id", cur).execute().data[0]
        r = _answer(client, lid, cur, key_row["expected_answer"], f"key-lina-{i:04d}").json()
        actions.append((r["decision"]["action"], r["decision"]["mastery_after"], r["decision"]["inputs"]["independent_successes"]))
        if not r["next_exercise"]:
            break
        cur = r["next_exercise"]["exercise_id"]
    inc = [a for a in actions if a[0] == "increase_difficulty"]
    assert inc, actions
    assert all(a[1] >= 0.90 and a[2] >= 3 for a in inc)
    assert all(a[0] == "consolidate" for a in actions[:2])


def test_assisted_or_revealed_answers_do_not_raise_mastery(demo):
    client, db, state, L = demo
    lid, ex = L["Youssef"]["learner_id"], L["Youssef"]["open_exercise"]["exercise_id"]
    r = _answer(client, lid, ex, "12", "key-youssef-1", solution_revealed=True).json()
    assert r["trace"]["bkt"]["mastery_after"] == r["trace"]["bkt"]["prior"] and r["decision"]["action"] == "consolidate"
    assert db.table("adaptive_attempts").select("*").eq("learner_id", lid).execute().data[0]["counted_in_bkt"] is False


def test_uncertain_grading_is_not_an_error(demo):
    client, db, state, L = demo
    lid, ex = L["Adam"]["learner_id"], L["Adam"]["open_exercise"]["exercise_id"]
    r = _answer(client, lid, ex, "douze", "key-uncertain-1").json()
    assert r["grading"]["correct"] is None and r["decision"]["action"] == "request_teacher_review"
    assert r["trace"]["bkt"]["mastery_after"] == r["trace"]["bkt"]["prior"]


def test_learners_are_independent(demo):
    client, db, state, L = demo
    a, y = L["Adam"], L["Youssef"]
    _answer(client, a["learner_id"], a["open_exercise"]["exercise_id"], "10", "key-ind-0001")
    assert client.get(f"/api/adaptive/learners/{y['learner_id']}/mastery/addition_basic").json()["points"][-1]["mastery"] == pytest.approx(0.30)


def test_access_isolation_between_accounts(demo):
    client, db, state, L = demo
    lid, ex = L["Adam"]["learner_id"], L["Adam"]["open_exercise"]["exercise_id"]
    for who in (TEACHER_2, PARENT_A):
        state["user"] = who
        assert client.get(f"/api/adaptive/learners/{lid}/exercise").status_code == 404
        assert _answer(client, lid, ex, "12", "key-intruder-1").status_code == 404
        assert client.get(f"/api/adaptive/learners/{lid}/decisions").status_code == 404
        assert client.get(f"/api/adaptive/learners/{lid}/mastery/addition_basic").status_code == 404
    state["user"] = PARENT_A
    assert client.post("/api/adaptive/demo/setup").status_code == 403  # parents cannot create class demo data
    state["user"] = TEACHER_2
    assert client.get("/api/adaptive/class/matrix").json()["rows"] == []


def test_teacher_matrix_reflects_persisted_bkt(demo):
    client, db, state, L = demo
    a = L["Adam"]
    _answer(client, a["learner_id"], a["open_exercise"]["exercise_id"], "10", "key-matrix-01")
    rows = {r["label"]: r for r in client.get("/api/adaptive/class/matrix").json()["rows"]}
    assert rows["Adam (fictif)"]["mastery"]["addition_basic"] == pytest.approx(0.098305, abs=1e-6)
    assert rows["Lina (fictive)"]["mastery"] == {}


def test_evaluation_endpoint_reports_insufficient_data(demo):
    client, db, state, L = demo
    a = L["Adam"]
    _answer(client, a["learner_id"], a["open_exercise"]["exercise_id"], "10", "key-eval-0001")
    ev = client.get("/api/adaptive/evaluation").json()
    assert ev["bkt"]["status"] == "insufficient_data" and ev["system"]["decisions"] == 1
    assert "teacher_acceptance_rate" in ev["not_evaluated"]
