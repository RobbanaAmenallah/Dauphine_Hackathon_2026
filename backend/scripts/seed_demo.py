"""Seed fictional demonstration data.

- When run as a script (`python scripts/seed_demo.py`), populates the configured
  Supabase project via the Admin API (creates 1 teacher + 3 parent accounts,
  1 classroom, 3 children with distinct needs, 1 published homework with 3
  validated adaptations, observations, and sample attempts).
- `populate_local_dev_db(db)` seeds the same fictional dataset into `InMemoryDB`
  when running locally without a Supabase URL configured (development only,
  clearly surfaced in `/api/health`).
"""
from __future__ import annotations

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.db import DB, InMemoryDB, get_db, now_iso
from app.integrations.demo_fixtures import DemoAIService
from app.services.generation_service import cache_key, child_context, create_variant_row, item_payload, run_generation
from app.integrations.contracts import GenerationRequest

DEMO_ACCOUNTS = [
    {"id": "11111111-1111-4111-8111-111111111111", "email": "enseignante@demo.edu.tn", "password": "DemoPassword2026!", "role": "teacher", "display_name": "Mme Sonia Gharbi", "school_name": "École primaire Les Oliviers (Démo)"},
    {"id": "22222222-2222-4222-8222-222222222221", "email": "parent.lina@demo.edu.tn", "password": "DemoPassword2026!", "role": "parent", "display_name": "Amira Ben Ali"},
    {"id": "22222222-2222-4222-8222-222222222222", "email": "parent.mehdi@demo.edu.tn", "password": "DemoPassword2026!", "role": "parent", "display_name": "Karim Trabelsi"},
    {"id": "22222222-2222-4222-8222-222222222223", "email": "parent.youssef@demo.edu.tn", "password": "DemoPassword2026!", "role": "parent", "display_name": "Salma Mansouri"},
    {"id": "66666666-6666-4666-8666-666666666661", "email": "pedopsy@demo.edu.tn", "password": "DemoPassword2026!", "role": "professional", "display_name": "Dr Nadia Hamdi (pédopsychiatre — fictive)", "specialty": "pedopsychiatre"},
    {"id": "66666666-6666-4666-8666-666666666662", "email": "ergo@demo.edu.tn", "password": "DemoPassword2026!", "role": "professional", "display_name": "Karim Jaziri (ergothérapeute — fictif)", "specialty": "ergotherapeute"},
]

DEMO_CHILDREN = [
    {
        "id": "33333333-3333-4333-8333-333333333331",
        "parent_id": "22222222-2222-4222-8222-222222222221",
        "pseudonym": "Lina",
        "age": 9,
        "grade": "4e année primaire",
        "preferred_language": "fr",
        "avatar": "owl",
        "interests": ["dessin", "animaux", "cuisine"],
        "strengths": ["curieuse", "bonne mémoire visuelle", "persévérante"],
        "favorite_activities": ["coloriage", "puzzles"],
        "stated_content_preferences": ["accessible_text", "diagram"],
        "share_educational_context": True,
        "onboarding_completed": True,
        "onboarding_step": 5,
        "current_objective_concept_id": "fraction_of_quantity",
        "accommodations": ["visual_supports", "readable_spacing"],
        "barriers": ["Textes longs difficiles à décoder"],
    },
    {
        "id": "33333333-3333-4333-8333-333333333332",
        "parent_id": "22222222-2222-4222-8222-222222222222",
        "pseudonym": "Mehdi",
        "age": 10,
        "grade": "4e année primaire",
        "preferred_language": "fr",
        "avatar": "fox",
        "interests": ["football", "construction", "espace"],
        "strengths": ["calcul mental rapide", "enthousiaste"],
        "favorite_activities": ["jeux de blocs", "sport"],
        "stated_content_preferences": ["step_by_step"],
        "share_educational_context": True,
        "onboarding_completed": True,
        "onboarding_step": 5,
        "current_objective_concept_id": "fraction_of_quantity",
        "accommodations": ["chunked_instructions", "reduced_distractions"],
        "barriers": ["Consignes en plusieurs phrases difficiles à suivre d'un coup"],
    },
    {
        "id": "33333333-3333-4333-8333-333333333333",
        "parent_id": "22222222-2222-4222-8222-222222222223",
        "pseudonym": "Youssef",
        "age": 9,
        "grade": "4e année primaire",
        "preferred_language": "fr",
        "avatar": "turtle",
        "interests": ["jardinage", "musique", "fruits"],
        "strengths": ["très à l'aise en manipulation", "calme"],
        "favorite_activities": ["compter des objets", "chansons"],
        "stated_content_preferences": ["objects", "diagram"],
        "share_educational_context": True,
        "onboarding_completed": True,
        "onboarding_step": 5,
        "current_objective_concept_id": "fraction_of_quantity",
        "accommodations": ["concrete_objects", "visual_supports"],
        "barriers": ["Notations abstraites difficiles sans support concret"],
    },
]

CONCEPTS = [
    ("counting", "Dénombrer des objets", "عدّ الأشياء", "Nombres", "Dénombrer une collection jusqu'à 100."),
    ("addition_whole", "Addition de nombres entiers", "جمع الأعداد", "Opérations", "Calculer une somme de deux nombres."),
    ("subtraction_whole", "Soustraction de nombres entiers", "طرح الأعداد", "Opérations", "Calculer une différence."),
    ("multiplication_facts", "Tables de multiplication", "جدول الضرب", "Opérations", "Utiliser les tables de 2 à 10."),
    ("division_sharing", "Division comme partage", "القسمة كتوزيع", "Opérations", "Partager une collection en parts égales."),
    ("equal_parts", "Parts égales", "أجزاء متساوية", "Fractions", "Reconnaître si un tout est partagé en parts égales."),
    ("half_and_quarter", "Moitié et quart", "النصف والربع", "Fractions", "Identifier la moitié et le quart d'une forme."),
    ("unit_fraction", "Fraction unitaire", "الكسر الأحادي", "Fractions", "Nommer une fraction unitaire (1/n)."),
    ("numerator_denominator_roles", "Numérateur et dénominateur", "البسط والمقام", "Fractions", "Expliquer le rôle du numérateur et du dénominateur."),
    ("fraction_meaning", "Sens de la fraction", "معنى الكسر", "Fractions", "Identifier une fraction représentée."),
    ("fraction_representation", "Représenter une fraction", "تمثيل الكسر", "Fractions", "Représenter une fraction par un schéma."),
    ("fraction_of_quantity", "Fraction d'une quantité", "كسر من كمية", "Fractions", "Calculer la fraction d'une quantité (ex. 3/4 de 12)."),
    ("fraction_addition_same_denominator", "Additionner des fractions", "جمع الكسور", "Fractions", "Additionner des fractions de même dénominateur."),
    ("word_problem_fraction", "Problème avec des fractions", "مسألة بالكسور", "Résolution de problèmes", "Résoudre un problème simple utilisant une fraction."),
]

EDGES = [
    ("counting", "equal_parts", "PREREQUISITE", "Dénombrer avant de vérifier l'égalité des parts."),
    ("equal_parts", "half_and_quarter", "PREREQUISITE", "Moitié et quart sont des partages égaux."),
    ("half_and_quarter", "unit_fraction", "PREREQUISITE", "Généralisation des fractions unitaires."),
    ("unit_fraction", "numerator_denominator_roles", "PREREQUISITE", "Distinguer parts totales et parts prises."),
    ("numerator_denominator_roles", "fraction_meaning", "PREREQUISITE", "Comprendre a/b."),
    ("division_sharing", "fraction_of_quantity", "PREREQUISITE", "Partager en parts égales avant de prendre a parts."),
    ("fraction_meaning", "fraction_of_quantity", "PREREQUISITE", "Le sens de la fraction est requis."),
    ("fraction_of_quantity", "word_problem_fraction", "PREREQUISITE", "Appliquer dans un énoncé."),
    ("fraction_of_quantity", "division_sharing", "SIMILAR_TO", "Souvent confondus : partager en 4 ≠ prendre 3/4."),
    ("fraction_meaning", "fraction_representation", "PREREQUISITE", "Comprendre avant de dessiner."),
]

ASSESSMENT_ITEMS = [
    {"id": "A1", "concept_id": "fraction_meaning", "mission": "A", "representation": "accessible_text", "response_type": "choice", "difficulty": 1,
     "content": {"instruction_fr": "Une pizza est coupée en 4 parts égales. Léa mange 1 part. Quelle fraction de la pizza Léa a-t-elle mangée ?", "instruction_ar": "قُسّمت بيتزا إلى 4 أجزاء متساوية. أكلت ليلى جزءًا واحدًا. ما الكسر الذي أكلته؟", "audio_script_ar": "قُسّمت بيتزا إلى أربعة أجزاء متساوية. أكلت ليلى جزءًا واحدًا. ما الكسر الذي أكلته ليلى من البيتزا؟", "audio_script_fr": "Une pizza est coupée en quatre parts égales. Léa mange une part. Quelle fraction de la pizza Léa a-t-elle mangée ?", "choices": [{"id": "a", "label": "1/4"}, {"id": "b", "label": "1/2"}, {"id": "c", "label": "4/1"}]},
     "expected_answer": {"choice": "a"}},
    {"id": "B1", "concept_id": "fraction_meaning", "mission": "B", "representation": "diagram", "response_type": "choice", "difficulty": 1,
     "content": {"instruction_fr": "Regarde la barre. Quelle fraction est coloriée ?", "instruction_ar": "انظر إلى الشريط. ما الكسر الملوّن؟", "audio_script_ar": "انظر إلى الشريط. ما الكسر الملوّن؟", "audio_script_fr": "Regarde la barre. Quelle fraction est coloriée ?", "visual": {"type": "fraction_bar", "parts": 4, "shaded": 3}, "choices": [{"id": "a", "label": "1/4"}, {"id": "b", "label": "3/4"}, {"id": "c", "label": "4/3"}]},
     "expected_answer": {"choice": "b"}},
    {"id": "C1", "concept_id": "fraction_of_quantity", "mission": "C", "representation": "objects", "response_type": "count_objects", "difficulty": 1,
     "content": {"instruction_fr": "Voici 8 pommes. Choisis la moitié des pommes.", "instruction_ar": "هذه 8 تفاحات. اختر نصف التفاحات.", "audio_script_ar": "هذه ثماني تفاحات. اختر نصف التفاحات.", "audio_script_fr": "Voici huit pommes. Choisis la moitié des pommes.", "visual": {"type": "objects", "object": "apple", "count": 8}},
     "expected_answer": {"count": 4}},
    {"id": "D1", "concept_id": "fraction_meaning", "mission": "D", "representation": "audio", "response_type": "choice", "difficulty": 1,
     "content": {"instruction_fr": "Écoute l'histoire, puis choisis la bonne fraction.", "instruction_ar": "استمع إلى القصة ثم اختر الكسر الصحيح.", "audio_script_ar": "أقسم تفاحة إلى جزأين متساويين. أحتفظ بجزء واحد. ما الكسر الذي أحتفظ به من التفاحة؟", "audio_script_fr": "Je coupe une pomme en deux parts égales. Je garde une part. Quelle fraction de la pomme je garde ?", "audio_primary": True, "choices": [{"id": "a", "label": "2/1"}, {"id": "b", "label": "1/3"}, {"id": "c", "label": "1/2"}]},
     "expected_answer": {"choice": "c"}},
]

RESOURCES = [
    {"id": "66666666-6666-4666-8666-666666666661", "kind": "approved_resource", "title": "Partager en parts égales", "grade": "4e année primaire", "subject": "Mathématiques", "chapter": "Fractions", "concept_id": "equal_parts", "learning_objective": "Reconnaître si un tout est partagé en parts égales.", "difficulty": 1, "language": "fr", "content": {"sections": [{"heading": "Je découvre", "body": "Un tout est partagé en parts égales quand toutes les parts ont la même taille."}], "visual": {"type": "fraction_bar", "parts": 4, "shaded": 0}}, "source_name": "Équipe pédagogique (démonstration)", "source_reference": "DEMO-FR-01", "usage_permission": "Ressource de démonstration — non officielle"},
    {"id": "66666666-6666-4666-8666-666666666662", "kind": "approved_resource", "title": "Le sens de la fraction", "grade": "4e année primaire", "subject": "Mathématiques", "chapter": "Fractions", "concept_id": "fraction_meaning", "learning_objective": "Identifier une fraction représentée.", "difficulty": 1, "language": "fr", "content": {"sections": [{"heading": "Je découvre", "body": "Dans 3/4, 4 est le nombre de parts égales, 3 est le nombre de parts prises."}], "visual": {"type": "fraction_bar", "parts": 4, "shaded": 3}}, "source_name": "Équipe pédagogique (démonstration)", "source_reference": "DEMO-FR-02", "usage_permission": "Ressource de démonstration — non officielle"},
    {"id": "66666666-6666-4666-8666-666666666663", "kind": "approved_resource", "title": "Fraction d'une quantité", "grade": "4e année primaire", "subject": "Mathématiques", "chapter": "Fractions", "concept_id": "fraction_of_quantity", "learning_objective": "Calculer la fraction d'une quantité (ex. 3/4 de 12).", "difficulty": 2, "language": "fr", "content": {"sections": [{"heading": "Méthode", "body": "Partage 12 en 4 groupes égaux (3 par groupe), puis prends 3 groupes : 3 + 3 + 3 = 9."}], "visual": {"type": "object_groups", "object": "apple", "total": 12, "groups": 4, "highlight_groups": 3}}, "source_name": "Équipe pédagogique (démonstration)", "source_reference": "DEMO-FR-03", "usage_permission": "Ressource de démonstration — non officielle"},
    {"id": "66666666-6666-4666-8666-666666666664", "kind": "approved_resource", "title": "Partager une quantité", "grade": "4e année primaire", "subject": "Mathématiques", "chapter": "Opérations", "concept_id": "division_sharing", "learning_objective": "Partager une collection en parts égales.", "difficulty": 1, "language": "fr", "content": {"sections": [{"heading": "Je découvre", "body": "Partager 12 pommes entre 4 enfants donne 3 pommes chacun."}], "visual": {"type": "object_groups", "object": "apple", "total": 12, "groups": 4, "highlight_groups": 0}}, "source_name": "Équipe pédagogique (démonstration)", "source_reference": "DEMO-FR-04", "usage_permission": "Ressource de démonstration — non officielle"},
    {"id": "66666666-6666-4666-8666-666666666665", "kind": "approved_resource", "title": "معنى الكسر", "grade": "4e année primaire", "subject": "Mathématiques", "chapter": "Fractions", "concept_id": "fraction_meaning", "learning_objective": "تحديد الكسر الممثّل.", "difficulty": 1, "language": "ar", "content": {"sections": [{"heading": "أكتشف", "body": "في الكسر 3/4، العدد 4 يعني الأجزاء المتساوية و3 الأجزاء المأخوذة."}], "visual": {"type": "fraction_bar", "parts": 4, "shaded": 3}}, "source_name": "Équipe pédagogique (démonstration)", "source_reference": "DEMO-AR-01", "usage_permission": "Ressource de démonstration — non officielle"},
]


def seed_domain_data(db: DB) -> None:
    """Populate domain records (idempotent for InMemoryDB or fresh Supabase)."""
    for cid, fr, ar, chap, obj in CONCEPTS:
        db.table("educational_concepts").upsert({
            "id": cid, "label_fr": fr, "label_ar": ar, "grade": "4e année primaire",
            "subject": "Mathématiques", "chapter": chap, "description": obj, "learning_objective": obj,
        }, on_conflict="id").execute()
    for src, tgt, rel, rat in EDGES:
        db.table("concept_relationships").upsert({
            "source_concept_id": src, "target_concept_id": tgt, "relationship": rel, "rationale": rat, "reviewed_by_expert": False,
        }, on_conflict="source_concept_id,target_concept_id,relationship").execute()
    for it in ASSESSMENT_ITEMS:
        db.table("assessment_items").upsert(it, on_conflict="id").execute()
    for res in RESOURCES:
        db.table("curriculum_resources").upsert(res, on_conflict="id").execute()

    room_id = "44444444-4444-4444-8444-444444444441"
    teacher_id = DEMO_ACCOUNTS[0]["id"]
    db.table("classrooms").upsert({
        "id": room_id, "teacher_id": teacher_id, "name": "4e Année A — Mathématiques",
        "grade": "4e année primaire", "subject": "Mathématiques", "school_year": "2026-2027",
    }, on_conflict="id").execute()

    for c in DEMO_CHILDREN:
        acc = c["accommodations"]
        barriers = c["barriers"]
        row = {k: v for k, v in c.items() if k not in ("accommodations", "barriers")}
        db.table("children").upsert(row, on_conflict="id").execute()
        db.table("accessibility_preferences").upsert({
            "child_id": c["id"], "text_scale": 1.15 if c["pseudonym"] == "Lina" else 1.0,
            "comfortable_spacing": c["pseudonym"] == "Lina", "audio_enabled": True, "show_transcript": True,
            "quiet_mode": c["pseudonym"] == "Mehdi", "required_accommodations": acc,
        }, on_conflict="child_id").execute()
        db.table("child_educational_context").upsert({
            "child_id": c["id"], "known_barriers": barriers, "existing_accommodations": acc,
        }, on_conflict="child_id").execute()
        db.table("classroom_memberships").upsert({
            "id": f"55555555-5555-4555-8555-55555555555{c['id'][-1]}",
            "classroom_id": room_id, "child_id": c["id"], "status": "active",
        }, on_conflict="id").execute()

    # Original homework: "Calcule les trois quarts de 12." -> 9
    aid = "77777777-7777-4777-8777-777777777771"
    item_id = "77777777-7777-4777-8777-777777777772"
    a = db.table("assignments").upsert({
        "id": aid, "classroom_id": room_id, "teacher_id": teacher_id,
        "title": "Fractions d'une quantité (Démo)", "subject": "Mathématiques", "status": "published",
        "manual_text": "Calcule les trois quarts de 12.", "manual_correction": "9",
        "extraction_provenance": "demo_fixture", "verified_at": now_iso(), "published_at": now_iso(),
        "due_date": "2026-12-18",
    }, on_conflict="id").execute().data[0]
    item = db.table("assignment_items").upsert({
        "id": item_id, "assignment_id": aid, "position": 0,
        "question": "Calcule les trois quarts de 12.", "numbers": [3, 4, 12],
        "expected_answer": "9", "correction_explanation": "12 ÷ 4 = 3 ; 3 × 3 = 9.",
        "concept_id": "fraction_of_quantity", "learning_objective": "Calculer la fraction d'une quantité.",
        "difficulty": 2, "locked": True,
    }, on_conflict="id").execute().data[0]

    ai = DemoAIService()
    for c in DEMO_CHILDREN:
        child = db.table("children").select("*").eq("id", c["id"]).maybe_single().execute().data
        existing = db.table("adapted_variants").select("id").eq("assignment_id", aid).eq("child_id", c["id"]).execute().data
        if existing:
            continue
        key = cache_key(aid, item_id, c["id"], 1)
        vrow = create_variant_row(db, child=child, assignment=a, item=item, mode="adaptation", key=key)
        req = GenerationRequest(
            generation_mode="adaptation", original_item=item_payload(item),
            learning_objective=item["learning_objective"], concept_id="fraction_of_quantity",
            verified_correction="12 ÷ 4 = 3 ; 3 × 3 = 9.", target_difficulty=2,
            child=child_context(db, child), observations=[], resource_ids=[RESOURCES[2]["id"]], output_language="fr",
        )
        done = run_generation(db, ai, vrow, req, verified_answer="9")
        db.table("adapted_variants").update({"status": "published", "approved_by": teacher_id, "approved_at": now_iso(), "published_at": now_iso()}).eq("id", done["id"]).execute()

    # Sample parent-teacher observations
    obs_seed = [
        {"id": "88888888-8888-4888-8888-888888888881", "child_id": DEMO_CHILDREN[0]["id"], "author_id": DEMO_ACCOUNTS[1]["id"], "author_role": "parent", "content": "Lina a très bien compris les fractions lorsque nous avons partagé une barre dessinée en 4 parts égales.", "context": "home", "concept_id": "fraction_of_quantity", "shared": True},
        {"id": "88888888-8888-4888-8888-888888888882", "child_id": DEMO_CHILDREN[2]["id"], "author_id": DEMO_ACCOUNTS[3]["id"], "author_role": "parent", "content": "Youssef comprend immédiatement le calcul lorsqu'on utilise des morceaux de pomme à la maison.", "context": "home", "concept_id": "fraction_of_quantity", "shared": True},
        {"id": "88888888-8888-4888-8888-888888888883", "child_id": DEMO_CHILDREN[2]["id"], "author_id": teacher_id, "author_role": "teacher", "content": "Youssef hésite sur les problèmes écrits sans illustration, mais participe activement avec des jetons.", "context": "classroom", "concept_id": "fraction_of_quantity", "shared": True},
    ]
    for o in obs_seed:
        db.table("parent_teacher_observations").upsert(o, on_conflict="id").execute()

    # Sample historical attempts for Lina so progress charts have real stored demo observations
    attempts_seed = [
        {"id": "99999999-9999-4999-8999-999999999991", "child_id": DEMO_CHILDREN[0]["id"], "concept_id": "fraction_meaning", "representation": "standard_text", "difficulty": 1, "child_answer": "1/3", "is_correct": False, "assistance": "hint", "completion_mode": "paper", "answer_source": "adult_entry", "confirmed_by": DEMO_ACCOUNTS[1]["id"], "confirmed_role": "parent", "idempotency_key": "seed-att-1"},
        {"id": "99999999-9999-4999-8999-999999999992", "child_id": DEMO_CHILDREN[0]["id"], "concept_id": "fraction_meaning", "representation": "diagram", "difficulty": 1, "child_answer": "3/4", "is_correct": True, "assistance": "independent", "completion_mode": "digital", "answer_source": "child_digital", "confirmed_by": DEMO_ACCOUNTS[1]["id"], "confirmed_role": "parent", "idempotency_key": "seed-att-2"},
        {"id": "99999999-9999-4999-8999-999999999993", "child_id": DEMO_CHILDREN[0]["id"], "concept_id": "fraction_of_quantity", "representation": "diagram", "difficulty": 2, "child_answer": "9", "is_correct": True, "assistance": "independent", "completion_mode": "digital", "answer_source": "child_digital", "confirmed_by": DEMO_ACCOUNTS[1]["id"], "confirmed_role": "parent", "idempotency_key": "seed-att-3"},
    ]
    for att in attempts_seed:
        try:
            db.table("exercise_attempts").upsert(att, on_conflict="id").execute()
        except Exception:
            pass


DEMO_ASSESSMENT_CHILD = {
    "id": "33333333-3333-4333-8333-333333333334", "parent_id": "22222222-2222-4222-8222-222222222221",
    "pseudonym": "Yasmine (fictive)", "age": 8, "grade": "3e année primaire", "preferred_language": "fr", "avatar": "owl",
    "interests": ["animaux", "histoires illustrées"], "share_educational_context": True, "onboarding_completed": False, "onboarding_step": 1,
    "current_objective_concept_id": "fraction_of_quantity",
}
DEMO_QUESTIONNAIRE = {
    "context": {"pseudonym": "Yasmine (fictive)", "age": 8, "grade": "3e année primaire", "preferred_language": "fr",
                "subjects": ["math", "reading", "arabic"], "diagnosis": "Dyslexie (diagnostic externe — donnée fictive)",
                "existing_accommodations": ["Consignes lues à voix haute", "Temps supplémentaire"],
                "specialist_recommendations": "Orthophoniste : privilégier des consignes courtes et aérées (donnée fictive)."},
    "school_difficulties": ["reading_instructions", "math", "multi_step"],
    "difficulty_note": "Les longues consignes écrites en mathématiques la bloquent ; elle comprend mieux avec un dessin.",
    "strengths": {"interests": ["animaux", "histoires illustrées", "dessin"], "favorite_activities": ["puzzles", "coloriage"],
                  "independent_activities": "Range ses jouets et prépare son goûter seule.",
                  "home_strategies": "Dessiner le problème avant de calculer."},
    "accessibility": ["short_instructions", "extra_time", "breaks", "larger_text"],
    "autonomy": {"schoolbag": "with_help", "start_homework": "with_help", "routines": "independent", "ask_help": "sometimes"},
    "priorities": ["math_understanding", "homework_independence", "confidence"],
}


def seed_initial_assessment_demo(db: DB) -> None:
    """Fictional end-to-end initial assessment (clearly labelled demo data), played through the real API functions."""
    from app.api import initial_assessment as ia
    from app.security.auth import CurrentUser

    if db.table("individual_learning_profiles").select("id").eq("child_id", DEMO_ASSESSMENT_CHILD["id"]).execute().data:
        return
    db.table("children").upsert(DEMO_ASSESSMENT_CHILD, on_conflict="id").execute()
    db.table("classroom_memberships").upsert({"id": "55555555-5555-4555-8555-555555555554", "classroom_id": "44444444-4444-4444-8444-444444444441",
                                              "child_id": DEMO_ASSESSMENT_CHILD["id"], "status": "active"}, on_conflict="id").execute()
    parent = CurrentUser(id=DEMO_ACCOUNTS[1]["id"], role="parent", display_name=DEMO_ACCOUNTS[1]["display_name"], locale="fr", email=DEMO_ACCOUNTS[1]["email"])
    cid = DEMO_ASSESSMENT_CHILD["id"]
    ia.save_questionnaire(cid, ia.QuestionnaireBody(current_step=7, completed=True, answers=DEMO_QUESTIONNAIRE), parent, db)
    sid = ia.start_or_resume(ia.StartBody(child_id=cid, display_mode="adventure"), parent, db)["session"]["id"]
    ia.calibration(sid, ia.CalibrationBody(interaction_mode="tap", checks={"large_button": True, "next_screen": True, "select_object": True,
                                                                           "audio_heard": True, "language_ok": True}), parent, db)
    ia.comfort(sid, ia.ComfortBody(chosen_screen="adventure", wants_audio=True, larger_text=True), parent, db)
    for i in range(30):
        nxt = ia.next_activity(sid, ia.NextBody(), parent, db)
        if nxt["decision"]["action"] != "present":
            break
        act = nxt["activity"]
        exp = db.table("assessment_sessions").select("*").eq("id", sid).maybe_single().execute().data["current_activity"]["expected"]
        assistance, replays, answer = "none", 0, None
        if "choice" in exp:
            answer = {"choice": exp["choice"]}
        elif "count" in exp:
            answer = {"count": exp["count"]}
        elif "sequence" in exp:
            answer = {"sequence": exp["sequence"], "interaction_errors": 1 if act["game"] == "connect_stars" else 0}
        elif "selected" in exp:
            answer = {"selected": exp["selected"]}
        elif "pairs" in exp:
            answer = {"pairs_found": exp["pairs"], "flips": 9}
        if act["game"] == "math_task" and act["format"] == "text":
            assistance, replays = "clarification", 2           # asks for the written instruction to be clarified
        if act["game"] == "schoolbag" and i < 10:
            answer = {"selected": exp["selected"][:-1]}         # forgets one item
            assistance = "hint"
        if act["game"] == "find_object" and act["difficulty"] > 1:
            replays = 1
        ia.submit_observation(sid, ia.ObservationBody(activity_id=act["activity_id"], answer=answer, assistance_level=assistance,
                                                      instruction_replays=replays, response_ms=45000 + i * 3000,
                                                      idempotency_key=f"demo-yasmine-{i}"), parent, db, "fr")
    ia.complete(sid, ia.CompleteBody(parent_observation="Yasmine était très motivée par les animaux (observation fictive)."), parent, db, DemoAIService(), "fr")
    ia.set_sharing(cid, ia.SharingBody(share_teacher_summary=True), parent, db)


def populate_local_dev_db(db: InMemoryDB) -> None:
    for acc in DEMO_ACCOUNTS:
        db.table("profiles").upsert({
            "id": acc["id"], "role": acc["role"], "display_name": acc["display_name"],
            "locale": "fr", "school_name": acc.get("school_name"), "onboarding_completed": True,
            **({"specialty": acc["specialty"]} if acc.get("specialty") else {}),
        }, on_conflict="id").execute()
    seed_domain_data(db)
    seed_initial_assessment_demo(db)
    from app.engine.seed import seed_adaptive_demo
    seed_adaptive_demo(db, DEMO_ACCOUNTS, DEMO_CHILDREN)


if __name__ == "__main__":
    db = get_db()
    for acc in DEMO_ACCOUNTS:
        try:
            db.auth.admin.create_user({
                "id": acc["id"], "email": acc["email"], "password": acc["password"], "email_confirm": True,
                "user_metadata": {"role": acc["role"], "display_name": acc["display_name"], "locale": "fr"},
            })
        except Exception:
            pass
    seed_domain_data(db)
    seed_initial_assessment_demo(db)
    print("Seeded fictional demo data into Supabase successfully.")
