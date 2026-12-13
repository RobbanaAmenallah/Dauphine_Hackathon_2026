"""Professional space: consent gating, oversight controls honoured by the loop, isolation."""
from __future__ import annotations

import pytest

from app.security.auth import CurrentUser
from tests.test_api_and_contracts import PARENT_A, PARENT_B, TEACHER_1, env  # noqa: F401

PSY = CurrentUser(id="pro-psy", role="professional", display_name="Dr Fictive", locale="fr", email="psy@demo.tn")
ERGO = CurrentUser(id="pro-ergo", role="professional", display_name="Ergo Fictif", locale="fr", email="ergo@demo.tn")


@pytest.fixture
def pro_env(env):
    client, db, state = env
    for u, spec in ((PSY, "pedopsychiatre"), (ERGO, "ergotherapeute")):
        db.table("profiles").insert({"id": u.id, "role": "professional", "display_name": u.display_name, "locale": "fr", "specialty": spec}).execute()
    state["user"] = PARENT_A
    child = client.post("/api/children", json={"pseudonym": "Amine"}).json()
    learner = client.post(f"/api/adaptive/children/{child['id']}/enable").json()
    return client, db, state, child, learner


def _ans(client, learner, answer, key):
    ex = client.get(f"/api/adaptive/learners/{learner['learner_id']}/exercise").json()["exercise"]
    return client.post(f"/api/adaptive/learners/{learner['learner_id']}/answer", json={"exercise_id": ex["exercise_id"], "answer": answer, "idempotency_key": key})


def test_no_access_without_consent_then_grant_and_revoke(pro_env):
    client, db, state, child, learner = pro_env
    state["user"] = PSY
    assert client.get(f"/api/pro/children/{child['id']}").status_code == 404
    assert client.get("/api/pro/children").json()["children"] == []
    state["user"] = PARENT_A
    acc = client.post(f"/api/children/{child['id']}/professional-access", json={"professional_id": PSY.id, "scopes": ["progress"]}).json()
    state["user"] = PSY
    ov = client.get(f"/api/pro/children/{child['id']}").json()
    assert ov["profile"] is None  # 'profile' scope not granted
    assert "expected" not in str(ov) and "disclaimer" in ov
    assert client.put(f"/api/pro/children/{child['id']}/controls", json={"adaptation_paused": True}).status_code == 404  # no 'control' scope
    state["user"] = ERGO
    assert client.get(f"/api/pro/children/{child['id']}").status_code == 404  # another professional
    state["user"] = PARENT_A
    assert client.delete(f"/api/children/{child['id']}/professional-access/{acc['id']}").status_code == 200
    state["user"] = PSY
    assert client.get(f"/api/pro/children/{child['id']}").status_code == 404  # revoked


def test_role_boundaries_and_learner_endpoints(pro_env):
    client, db, state, child, learner = pro_env
    client.post(f"/api/children/{child['id']}/professional-access", json={"professional_id": PSY.id, "scopes": ["progress", "profile", "control"]})
    state["user"] = PSY
    lid = learner["learner_id"]
    assert client.get(f"/api/adaptive/learners/{lid}/mastery/addition_basic").status_code == 200  # read with consent
    assert client.get(f"/api/adaptive/learners/{lid}/exercise").status_code == 404  # no exercise view
    ex_id = learner["open_exercise"]["exercise_id"]
    assert client.post(f"/api/adaptive/learners/{lid}/answer", json={"exercise_id": ex_id, "answer": "12", "idempotency_key": "pro-try-0001"}).status_code == 404
    assert client.get(f"/api/children/{child['id']}/professional-access").status_code == 404
    state["user"] = PARENT_A
    assert client.get("/api/pro/children").status_code == 403
    state["user"] = PARENT_B
    assert client.get(f"/api/children/{child['id']}/professional-access").status_code == 404
    assert client.post(f"/api/children/{child['id']}/professional-access", json={"professional_id": PSY.id}).status_code == 404


def test_pause_forced_representation_and_difficulty_cap(pro_env):
    client, db, state, child, learner = pro_env
    client.post(f"/api/children/{child['id']}/professional-access", json={"professional_id": PSY.id, "scopes": ["progress", "control"]})
    state["user"] = PSY
    r = client.put(f"/api/pro/children/{child['id']}/controls", json={"forced_representation": "step_sequence", "max_difficulty": 2})
    assert r.status_code == 200
    state["user"] = PARENT_A
    r1 = _ans(client, learner, "10", "ctl-0001").json()
    assert r1["next_exercise"]["representation"] == "step_sequence"  # forced by professional, original data preserved
    state["user"] = PSY
    client.put(f"/api/pro/children/{child['id']}/controls", json={"adaptation_paused": True})
    state["user"] = PARENT_A
    r2 = _ans(client, learner, "12", "ctl-0002").json()
    assert r2["next_exercise"] is None and r2["trace"]["paused_by_control"] is True
    assert r2["decision"]["mastery_after"] > r2["decision"]["mastery_before"]  # BKT still recorded


def test_signoff_blocks_child_until_approved_and_review_is_recorded(pro_env):
    client, db, state, child, learner = pro_env
    client.post(f"/api/children/{child['id']}/professional-access", json={"professional_id": PSY.id, "scopes": ["progress", "control"]})
    state["user"] = PSY
    client.put(f"/api/pro/children/{child['id']}/controls", json={"require_signoff": True})
    state["user"] = PARENT_A
    r = _ans(client, learner, "10", "sig-0001").json()
    assert r["next_exercise"] is not None
    assert client.get(f"/api/adaptive/learners/{learner['learner_id']}/exercise").json()["exercise"] is None  # hidden until sign-off
    state["user"] = PSY
    ov = client.get(f"/api/pro/children/{child['id']}").json()
    assert len(ov["pending_signoff"]) == 1
    assert client.post(f"/api/pro/children/{child['id']}/exercises/{ov['pending_signoff'][0]['exercise_id']}/approve").json()["status"] == "open"
    rv = client.post(f"/api/pro/children/{child['id']}/decisions/{ov['decisions'][0]['id']}/review", json={"verdict": "flag", "note": "À discuter"})
    assert rv.status_code == 200
    assert client.get(f"/api/pro/children/{child['id']}").json()["decisions"][0]["review"]["verdict"] == "flag"
    n = client.post(f"/api/pro/children/{child['id']}/notes", json={"text": "Privilégier des consignes courtes."}).json()
    state["user"] = PARENT_A
    assert any(x["id"] == n["id"] for x in client.get(f"/api/children/{child['id']}/professional-notes").json()["notes"])
    assert client.get(f"/api/adaptive/learners/{learner['learner_id']}/exercise").json()["exercise"] is not None


def test_child_session_endpoints_are_child_safe(pro_env):
    client, db, state, child, learner = pro_env
    login = client.put(f"/api/children/{child['id']}/child-login", json={"pin": "4821"}).json()["login"]
    tok = client.post("/api/child-auth/login", json={"login_id": login["login_id"], "pin": "4821"}).json()["token"]
    h = {"Authorization": f"Bearer {tok}"}
    ex = client.get("/api/adaptive/child/exercise", headers=h).json()["exercise"]
    assert ex and "expected" not in str(ex)
    r = client.post("/api/adaptive/child/answer", headers=h, json={"exercise_id": ex["exercise_id"], "answer": "10", "idempotency_key": "child-0001"}).json()
    assert set(r) == {"feedback", "next_exercise"} and "mastery" not in str(r)
    assert client.get("/api/adaptive/child/exercise").status_code == 401
    assert client.get("/api/adaptive/child/exercise", headers={"Authorization": "Bearer forged"}).status_code == 401
