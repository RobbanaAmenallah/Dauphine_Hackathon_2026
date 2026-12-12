"""Localization tests: content language vs interface language, Arabic generation, Arabic PDF, localized feedback."""
from __future__ import annotations

from app.i18n import CATALOG, normalize_lang, tr
from app.integrations.contracts import ChildContext, GenerationRequest
from app.integrations.demo_fixtures import DemoAIService
from app.services.pdf_service import html_to_pdf_bytes, render_worksheet_html

from tests.test_api_and_contracts import PARENT_A, TEACHER_1, env  # noqa: F401  (fixture re-export)


def test_catalog_has_both_languages_for_every_key():
    missing = [k for k, v in CATALOG.items() if not v.get("fr") or not v.get("ar")]
    assert missing == []


def test_lang_negotiation():
    assert normalize_lang("ar-TN,ar;q=0.9,fr;q=0.8") == "ar"
    assert normalize_lang("fr-FR") == "fr"
    assert normalize_lang(None) == "fr"
    assert normalize_lang("en-US") == "fr"


def _req(lang: str, question: str, rep: str = "diagram") -> GenerationRequest:
    return GenerationRequest(
        generation_mode="adaptation",
        original_item={"question": question},
        learning_objective="Calculer la fraction d'une quantité",
        concept_id="fraction_of_quantity",
        verified_correction="9",
        target_representation=rep,
        child=ChildContext(child_ref="c1", grade="4", language=lang),
        output_language=lang,
    )


def test_arabic_generation_preserves_objective_and_answer():
    svc = DemoAIService()
    fr = svc.generate_exercise(_req("fr", "Calcule les trois quarts de 12."))
    ar = svc.generate_exercise(_req("ar", "احسب ثلاثة أرباع العدد 12."))
    assert fr.language == "fr" and ar.language == "ar"
    assert fr.expected_answer == ar.expected_answer == "9"
    assert any("؀" <= ch <= "ۿ" for ch in ar.instruction)
    # Arabic objective is translated, not left in French
    assert "Calculer" not in ar.learning_objective


def test_arabic_pdf_renders_with_embedded_font_and_no_answer_on_worksheet():
    ex = DemoAIService().generate_exercise(_req("ar", "احسب ثلاثة أرباع العدد 12.", "objects")).model_dump()
    sheet = render_worksheet_html(exercise=ex, include_correction=False)
    corr = render_worksheet_html(exercise=ex, include_correction=True)
    assert 'lang="ar" dir="rtl"' in sheet
    assert "font-family: 'Tajawal'" in sheet and "data:font/woff2;base64," in sheet
    assert '<bdi dir="ltr" class="math">3/4</bdi>' in sheet
    assert ex["correction_explanation"] not in sheet and tr("ar", "pdf.expected") not in sheet
    assert tr("ar", "pdf.expected") in corr and tr("ar", "pdf.adult_only") in corr
    assert "Ma réponse" not in sheet and tr("ar", "pdf.my_answer") in sheet
    assert html_to_pdf_bytes(sheet).startswith(b"%PDF")


def test_content_language_separates_generation_cache_and_feedback_is_localized(env):  # noqa: F811
    client, db, state = env
    child = client.post("/api/children", json={"pseudonym": "Lina"}).json()
    code = client.post("/api/invitations", json={"child_id": child["id"]}).json()["code"]
    state["user"] = TEACHER_1
    room = client.post("/api/classrooms", json={"name": "4e"}).json()
    client.post("/api/invitations/redeem", json={"code": code, "classroom_id": room["id"]})
    a = client.post("/api/assignments", data={"classroom_id": room["id"], "title": "Fractions", "manual_text": "Calcule les trois quarts de 12.", "manual_correction": "9"}).json()
    client.post(f"/api/assignments/{a['id']}/extract")
    client.post(f"/api/assignments/{a['id']}/verify", json={"title": "Fractions", "items": [{"question": "Calcule les trois quarts de 12.", "expected_answer": "9", "correction_explanation": "12 ÷ 4 = 3 ; 3 × 3 = 9", "concept_id": "fraction_of_quantity", "learning_objective": "Calculer la fraction d'une quantité.", "difficulty": 2}]})

    fr = client.post(f"/api/assignments/{a['id']}/generate", json={"child_ids": [child["id"]], "target_language": "fr"}).json()["variants"][0]
    ar = client.post(f"/api/assignments/{a['id']}/generate", json={"child_ids": [child["id"]], "target_language": "ar"}, headers={"Accept-Language": "ar"}).json()["variants"][0]
    assert fr["content"]["language"] == "fr"
    assert ar["content"]["language"] == "ar"  # not served from the French cache entry
    assert fr["content"]["expected_answer"] == ar["content"]["expected_answer"]
    # The teacher's original stays untouched
    assert db.table("assignments").select("*").eq("id", a["id"]).execute().data[0]["title"] == "Fractions"

    # Assessment feedback follows Accept-Language
    state["user"] = PARENT_A
    sess = client.post("/api/assessments/sessions", json={"child_id": child["id"], "concept_id": "fraction_meaning", "activity_count": 4}, headers={"Accept-Language": "ar"}).json()
    sid = sess["session"]["id"]
    first = sess["items"][0]
    res = client.post(f"/api/assessments/sessions/{sid}/responses", headers={"Accept-Language": "ar"}, json={"item_id": first["id"], "outcome_override": "skipped", "idempotency_key": "ar-skip-1"}).json()
    assert res.get("feedback_code") == "skipped", (sess, res)
    assert res["feedback"] == tr("ar", "fb.skipped")
