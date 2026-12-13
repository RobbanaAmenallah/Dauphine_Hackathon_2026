"""Child space: login created by the parent (identifier + 4-digit code)."""
from __future__ import annotations

from app.api import child_accounts as mod
from tests.test_api_and_contracts import PARENT_A, PARENT_B, env  # noqa: F401  (fixture re-export)


def _login(client, login_id, pin):
    return client.post("/api/child-auth/login", json={"login_id": login_id, "pin": pin})


def test_parent_creates_login_and_child_sees_only_own_space(env):
    client, db, state = env
    child = client.post("/api/children", json={"pseudonym": "Amine"}).json()
    assert client.get(f"/api/children/{child['id']}/child-login").json() == {"login": None}

    assert client.put(f"/api/children/{child['id']}/child-login", json={"pin": "12a4"}).status_code == 422
    login = client.put(f"/api/children/{child['id']}/child-login", json={"pin": "4821"}).json()["login"]
    assert login["login_id"].startswith("amine-")
    stored = db.table("child_logins").select("*").eq("child_id", child["id"]).execute().data[0]
    assert "4821" not in stored["pin_hash"]  # only a salted hash is kept

    assert _login(client, login["login_id"], "0000").status_code == 401
    r = _login(client, login["login_id"].upper(), "4821")
    assert r.status_code == 200
    token = r.json()["token"]
    me = client.get("/api/child-space/me", headers={"Authorization": f"Bearer {token}"}).json()
    assert me["child"]["pseudonym"] == "Amine" and me["homework"] == []
    assert client.get("/api/child-space/me").status_code == 401
    assert client.get("/api/child-space/me", headers={"Authorization": "Bearer child.forged"}).status_code == 401

    # Changing the code keeps the identifier and signs the child out everywhere.
    again = client.put(f"/api/children/{child['id']}/child-login", json={"pin": "9999"}).json()["login"]
    assert again["login_id"] == login["login_id"]
    assert client.get("/api/child-space/me", headers={"Authorization": f"Bearer {token}"}).status_code == 401
    assert _login(client, login["login_id"], "9999").status_code == 200


def test_lock_after_repeated_wrong_codes(env):
    client, db, state = env
    child = client.post("/api/children", json={"pseudonym": "Sara"}).json()
    login_id = client.put(f"/api/children/{child['id']}/child-login", json={"pin": "1357"}).json()["login"]["login_id"]
    for _ in range(mod.MAX_FAILED - 1):
        assert _login(client, login_id, "0000").status_code == 401
    assert _login(client, login_id, "0000").status_code == 429
    r = _login(client, login_id, "1357")  # even the right code waits for the lock to expire
    assert r.status_code == 429 and r.json()["detail"]["code"] == "child_login_locked"


def test_other_parent_cannot_manage_login(env):
    client, db, state = env
    child = client.post("/api/children", json={"pseudonym": "Amine"}).json()
    client.put(f"/api/children/{child['id']}/child-login", json={"pin": "4821"})

    state["user"] = PARENT_B
    assert client.get(f"/api/children/{child['id']}/child-login").status_code == 404  # existence not revealed
    assert client.put(f"/api/children/{child['id']}/child-login", json={"pin": "0000"}).status_code == 404
    assert client.delete(f"/api/children/{child['id']}/child-login").status_code == 404

    state["user"] = PARENT_A
    assert client.delete(f"/api/children/{child['id']}/child-login").status_code == 204
    assert client.get(f"/api/children/{child['id']}/child-login").json() == {"login": None}
