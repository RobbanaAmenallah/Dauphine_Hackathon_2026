"""Automated unit & integration tests for the Web Workstream Backend."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import httpx
import pytest
from fastapi.testclient import TestClient

from app.db import InMemoryDB, get_db
from app.integrations.ai_client import AIServiceError, LiveAIService, get_ai_service
from app.integrations.contracts import AdaptedExercise
from app.integrations.demo_fixtures import DemoAIService
from app.main import app
from app.security.auth import CurrentUser, get_current_user
from app.services.invitations import check_invitation, hash_code
from app.services.pdf_service import html_to_pdf_bytes, render_worksheet_html

PARENT_A = CurrentUser(id="parent-a", role="parent", display_name="Amira Ben Ali", locale="fr", email="amira@demo.tn")
PARENT_B = CurrentUser(id="parent-b", role="parent", display_name="Karim Trabelsi", locale="fr", email="karim@demo.tn")
TEACHER_1 = CurrentUser(id="teacher-1", role="teacher", display_name="Mme Sonia Gharbi", locale="fr", email="sonia@demo.tn")
TEACHER_2 = CurrentUser(id="teacher-2", role="teacher", display_name="M. Youssef", locale="fr", email="youssef@demo.tn")


def _seed_db() -> InMemoryDB:
    db = InMemoryDB()
    for u in (PARENT_A, PARENT_B, TEACHER_1, TEACHER_2):
        db.table("profiles").insert({"id": u.id, "role": u.role, "display_name": u.display_name, "locale": u.locale}).execute()
    db.table("educational_concepts").insert([
        {"id": "division_sharing", "label_fr": "Division comme partage", "grade": "4e année primaire", "subject": "Mathématiques", "chapter": "Opérations", "description": "Partager", "learning_objective": "Partager en parts égales"},
        {"id": "fraction_meaning", "label_fr": "Sens de la fraction", "grade": "4e année primaire", "subject": "Mathématiques", "chapter": "Fractions", "description": "Sens", "learning_objective": "Identifier une fraction"},
        {"id": "fraction_of_quantity", "label_fr": "Fraction d'une quantité", "grade": "4e année primaire", "subject": "Mathématiques", "chapter": "Fractions", "description": "Calculer", "learning_objective": "Calculer la fraction d'une quantité"},
    ]).execute()
    db.table("concept_relationships").insert([
        {"source_concept_id": "division_sharing", "target_concept_id": "fraction_of_quantity", "relationship": "PREREQUISITE", "rationale": "Partager d'abord"},
        {"source_concept_id": "fraction_of_quantity", "target_concept_id": "division_sharing", "relationship": "SIMILAR_TO", "rationale": "Souvent confondus"},
    ]).execute()
    db.table("assessment_items").insert([
        {"id": "A1", "concept_id": "fraction_meaning", "mission": "A", "representation": "accessible_text", "response_type": "choice", "difficulty": 1, "content": {"instruction_fr": "1/4 ?", "choices": [{"id": "a", "label": "1/4"}]}, "expected_answer": {"choice": "a"}},
        {"id": "B1", "concept_id": "fraction_meaning", "mission": "B", "representation": "diagram", "response_type": "choice", "difficulty": 1, "content": {"instruction_fr": "3/4 ?", "visual": {"type": "fraction_bar", "parts": 4, "shaded": 3}, "choices": [{"id": "b", "label": "3/4"}]}, "expected_answer": {"choice": "b"}},
        {"id": "C1", "concept_id": "fraction_of_quantity", "mission": "C", "representation": "objects", "response_type": "count_objects", "difficulty": 1, "content": {"instruction_fr": "Moitié de 8", "visual": {"type": "objects", "object": "apple", "count": 8}}, "expected_answer": {"count": 4}},
        {"id": "D1", "concept_id": "fraction_meaning", "mission": "D", "representation": "audio", "response_type": "choice", "difficulty": 1, "content": {"instruction_fr": "Audio", "audio_script_fr": "Moitié", "choices": [{"id": "c", "label": "1/2"}]}, "expected_answer": {"choice": "c"}},
    ]).execute()
    return db


@pytest.fixture
def env():
    db = _seed_db()
    state = {"user": PARENT_A, "ai": DemoAIService()}
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: state["user"]
    app.dependency_overrides[get_ai_service] = lambda: state["ai"]
    client = TestClient(app)
    yield client, db, state
    app.dependency_overrides.clear()


def test_invitation_expiration_and_revocation(env):
    client, db, state = env
    child = client.post("/api/children", json={"pseudonym": "Yasmine"}).json()
    inv = client.post("/api/invitations", json={"child_id": child["id"]}).json()
    assert "code" in inv and "token_hash" not in inv

    # Expired check
    expired = check_invitation({"status": "active", "expires_at": (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()})
    assert not expired.ok and expired.code == "expired"

    # Revoke and verify teacher cannot redeem
    client.post(f"/api/invitations/{inv['id']}/revoke")
    state["user"] = TEACHER_1
    room = client.post("/api/classrooms", json={"name": "4e A"}).json()
    r = client.post("/api/invitations/redeem", json={"code": inv["code"], "classroom_id": room["id"]})
    assert r.status_code == 400 and r.json()["detail"]["code"] == "invitation_revoked"


def test_cross_family_and_medical_isolation(env):
    client, db, state = env
    child = client.post("/api/children", json={"pseudonym": "Sami"}).json()
    client.patch(f"/api/children/{child['id']}", json={"disclosed_condition": "Confidentiel", "share_educational_context": False})

    # Parent B cannot access Parent A's child
    state["user"] = PARENT_B
    assert client.get(f"/api/children/{child['id']}/profile").status_code == 404

    # Connected teacher sees child, but NEVER medical_info
    state["user"] = PARENT_A
    inv = client.post("/api/invitations", json={"child_id": child["id"]}).json()
    state["user"] = TEACHER_1
    room = client.post("/api/classrooms", json={"name": "4e B"}).json()
    assert client.post("/api/invitations/redeem", json={"code": inv["code"], "classroom_id": room["id"]}).status_code == 200
    prof = client.get(f"/api/children/{child['id']}/profile").json()
    assert prof["medical_info"] is None
    assert prof["educational_context"] is None  # share_educational_context is False

    # Teacher 2 cannot access Teacher 1's classroom or child
    state["user"] = TEACHER_2
    assert client.get(f"/api/classrooms/{room['id']}").status_code == 404
    assert client.get(f"/api/children/{child['id']}/profile").status_code == 404


def test_assessment_pause_skip_and_no_answer_leak(env):
    client, db, state = env
    child = client.post("/api/children", json={"pseudonym": "Nour"}).json()
    sess = client.post("/api/assessments/sessions", json={"child_id": child["id"]}).json()
    assert len(sess["items"]) == 4
    # Expected answers must never be sent to child screen
    for it in sess["items"]:
        assert "expected_answer" not in it

    sid = sess["session"]["id"]
    assert client.post(f"/api/assessments/sessions/{sid}/pause").json()["session"]["status"] == "paused"
    # Resume returns same session
    resumed = client.post("/api/assessments/sessions", json={"child_id": child["id"]}).json()
    assert resumed["session"]["id"] == sid and resumed["session"]["status"] == "in_progress"

    # Skip is not recorded as failure
    skip = client.post(f"/api/assessments/sessions/{sid}/responses", json={
        "item_id": sess["items"][0]["id"], "outcome_override": "skipped", "idempotency_key": "skip-1"
    }).json()
    assert skip["response"]["outcome"] == "skipped"

    done = client.post(f"/api/assessments/sessions/{sid}/complete", json={"parent_observation": "À l'aise avec les images"}).json()
    assert done["adult_summary"]["provisional"] is True
    assert any("pas compté comme un échec" in u["text"] for u in done["adult_summary"]["uncertainties"])


def test_graph_edge_filtering_and_contract_xss_rejection(env):
    client, db, state = env
    prereqs = client.get("/api/concepts?relationship=PREREQUISITE").json()["relationships"]
    assert all(e["relationship"] == "PREREQUISITE" for e in prereqs) and len(prereqs) == 1

    # Malformed / XSS HTML rejected at contract boundary
    with pytest.raises(Exception):
        AdaptedExercise.model_validate({
            "concept_id": "fraction_of_quantity", "learning_objective": "Obj", "generation_mode": "adaptation",
            "representation": "accessible_text", "difficulty": 2, "title": "Test",
            "instruction": "<script>alert(1)</script>", "response": {"type": "short_answer"},
            "expected_answer": "9", "correction_explanation": "9", "adaptation_rationale": "Test",
            "validation": {"status": "passed"},
        })


def test_live_ai_client_malformed_and_failure_handling():
    transport = httpx.MockTransport(lambda req: httpx.Response(200, json={"broken": True}))
    live = LiveAIService("http://ai.local", transport=transport)
    with pytest.raises(AIServiceError) as exc:
        live.extract_assignment(source=None, source_mime=None, correction=None, correction_mime=None, manual_text="x", manual_correction=None, title_hint=None)
    assert exc.value.code == "malformed_response"


def test_end_to_end_teacher_parent_feedback_loop_and_pdf(env):
    client, db, state = env
    # 1. Parent creates 3 children with distinct needs & invites teacher
    c1 = client.post("/api/children", json={"pseudonym": "Lina"}).json()
    client.put(f"/api/children/{c1['id']}/accessibility", json={"required_accommodations": ["visual_supports"]})
    c2 = client.post("/api/children", json={"pseudonym": "Mehdi"}).json()
    client.put(f"/api/children/{c2['id']}/accessibility", json={"required_accommodations": ["chunked_instructions", "reduced_distractions"]})
    c3 = client.post("/api/children", json={"pseudonym": "Youssef"}).json()
    client.put(f"/api/children/{c3['id']}/accessibility", json={"required_accommodations": ["concrete_objects"]})

    codes = [client.post("/api/invitations", json={"child_id": c["id"]}).json()["code"] for c in (c1, c2, c3)]

    # 2. Teacher creates classroom and redeems all 3 invitations
    state["user"] = TEACHER_1
    room = client.post("/api/classrooms", json={"name": "4e Primaire — Maths"}).json()
    for code in codes:
        assert client.post("/api/invitations/redeem", json={"code": code, "classroom_id": room["id"]}).status_code == 200

    # 3. Unsupported file format rejected
    bad = client.post("/api/assignments", data={"classroom_id": room["id"], "title": "Bad"}, files={"source_file": ("a.exe", b"mz", "application/octet-stream")})
    assert bad.status_code == 415

    # 4. Teacher uploads homework once, extracts, verifies
    a = client.post("/api/assignments", data={
        "classroom_id": room["id"], "title": "Fractions d'une quantité",
        "manual_text": "Calcule les trois quarts de 12.", "manual_correction": "9"
    }).json()
    ext = client.post(f"/api/assignments/{a['id']}/extract").json()
    assert ext["provenance"] == "demo_fixture"
    assert client.post(f"/api/assignments/{a['id']}/verify", json={
        "title": "Fractions d'une quantité",
        "items": [{"question": "Calcule les trois quarts de 12.", "expected_answer": "9", "correction_explanation": "12 ÷ 4 = 3 ; 3 × 3 = 9", "concept_id": "fraction_of_quantity", "learning_objective": "Calculer la fraction d'une quantité.", "difficulty": 2}],
    }).status_code == 200

    # 5. Generate personalized variants for all 3 children
    gen = client.post(f"/api/assignments/{a['id']}/generate", json={"child_ids": [c1["id"], c2["id"], c3["id"]]}).json()
    reps = {v["child_id"]: v["representation"] for v in gen["variants"]}
    assert reps[c1["id"]] == "diagram"
    assert reps[c2["id"]] == "step_by_step"
    assert reps[c3["id"]] == "objects"

    # 6. Publication gated until approval
    assert client.post(f"/api/assignments/{a['id']}/publish").status_code == 400
    for v in gen["variants"]:
        assert client.post(f"/api/variants/{v['id']}/approve").status_code == 200
    pub = client.post(f"/api/assignments/{a['id']}/publish").json()
    assert len(pub["published_variant_ids"]) == 3

    # 7. Parent views published homework, child view hides expected_answer, PDF renders
    state["user"] = PARENT_A
    v1_id = gen["variants"][0]["id"]
    cv = client.get(f"/api/variants/{v1_id}?view=child").json()
    assert "expected_answer" not in cv["exercise"]

    pdf_res = client.get(f"/api/variants/{v1_id}/pdf")
    assert pdf_res.status_code == 200 and pdf_res.content.startswith(b"%PDF")

    # Arabic RTL HTML rendering check
    ar_html = render_worksheet_html(exercise={"language": "ar", "title": "الكسور", "instruction": "احسب ثلاثة أرباع 12", "learning_objective": "كسر من كمية"}, student_ref="لينا")
    assert 'dir="rtl"' in ar_html and "الكسور" in ar_html

    # 8. Continuous feedback loop: failed attempt -> TRY_ALTERNATIVE_FORMAT; duplicate attempt idempotent
    fail1 = client.post("/api/attempts", json={
        "child_id": c1["id"], "variant_id": v1_id, "concept_id": "fraction_of_quantity", "representation": "accessible_text",
        "difficulty": 2, "child_answer": "6", "is_correct": False, "assistance": "independent", "completion_mode": "digital",
        "idempotency_key": "att-1"
    }).json()
    assert fail1["recommendation"]["action"] == "TRY_ALTERNATIVE_FORMAT"
    assert fail1["next_variant"] is not None

    dup = client.post("/api/attempts", json={
        "child_id": c1["id"], "variant_id": v1_id, "concept_id": "fraction_of_quantity", "representation": "accessible_text",
        "difficulty": 2, "child_answer": "6", "is_correct": False, "assistance": "independent", "completion_mode": "digital",
        "idempotency_key": "att-1"
    }).json()
    assert dup["duplicate"] is True

    # Second failure with another representation -> PRACTICE_PREREQUISITE
    fail2 = client.post("/api/attempts", json={
        "child_id": c1["id"], "concept_id": "fraction_of_quantity", "representation": "diagram",
        "difficulty": 2, "child_answer": "8", "is_correct": False, "assistance": "hint", "completion_mode": "paper",
        "idempotency_key": "att-2"
    }).json()
    assert fail2["recommendation"]["action"] == "PRACTICE_PREREQUISITE"
    assert fail2["recommendation"]["target_concept_id"] == "division_sharing"

    # Assisted success != independent progression; 3 distinct independent successes -> INCREASE_DIFFICULTY + teacher review
    for i in range(3):
        r = client.post("/api/attempts", json={
            "child_id": c2["id"], "variant_id": f"v-distinct-{i}", "concept_id": "fraction_of_quantity", "representation": "step_by_step",
            "difficulty": 2, "child_answer": "9", "is_correct": True, "assistance": "independent", "completion_mode": "digital",
            "idempotency_key": f"indep-{i}", "generate_next": False
        }).json()
    assert r["recommendation"]["action"] == "INCREASE_DIFFICULTY"
    assert r["recommendation"]["requires_teacher_review"] is True
