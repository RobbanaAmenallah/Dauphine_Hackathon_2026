"""DEMO FIXTURES — NOT THE AI ENGINE.

Deterministic, clearly labelled stand-ins that satisfy contract v1 so that the web
workflows (review, publication, printing, feedback loop) can be demonstrated while the
AI workstream service is unavailable. Every object returned here carries
`provenance = "demo_fixture"` and the UI shows a "Démonstration" label.

These scripted responses intentionally cover only the fractions demo scenario.
They are not a pedagogical algorithm, do not perform document analysis, and must not
be used in production (AI_MODE=live disables them entirely).
"""
from __future__ import annotations

import re

from app.integrations.contracts import (
    AdaptedExercise,
    AnswerExtraction,
    ExtractedItem,
    ExtractionResult,
    GenerationRequest,
    NextExerciseRequest,
    Recommendation,
    RecommendationRequest,
    SupportingObservation,
    TextSummary,
    ValidationCheck,
    ValidationReport,
)

_WORDS = [
    (r"les?\s+trois\s+quarts", (3, 4)), (r"les?\s+deux\s+tiers", (2, 3)), (r"la\s+moiti[ée]", (1, 2)),
    (r"(?:le|un)\s+tiers", (1, 3)), (r"(?:le|un)\s+quart", (1, 4)), (r"les?\s+deux\s+cinqui[èe]mes", (2, 5)),
]

# Fixture copy of the seed graph's PREREQUISITE edges used for scripted demo answers only.
_FIXTURE_PREREQ = {
    "fraction_of_quantity": "division_sharing",
    "word_problem_fraction": "fraction_of_quantity",
    "fraction_meaning": "numerator_denominator_roles",
    "division_sharing": "multiplication_facts",
}
_FIXTURE_NEXT = {"division_sharing": "fraction_of_quantity", "fraction_of_quantity": "word_problem_fraction", "fraction_meaning": "fraction_representation"}

_LABEL = {
    "accessible_text": "texte accessible", "diagram": "schéma", "objects": "objets concrets", "audio": "consigne audio",
    "step_by_step": "étapes guidées", "standard_text": "texte standard", "multimodal": "combinaison de supports",
}
_LABEL_AR = {
    "accessible_text": "نص ميسّر", "diagram": "رسم توضيحي", "objects": "أشياء ملموسة", "audio": "تعليمة صوتية",
    "step_by_step": "خطوات موجّهة", "standard_text": "نص عادي", "multimodal": "وسائل مدمجة",
}
_WORDS_AR = [
    (r"ثلاث(?:ة|ه)\s+أرباع", (3, 4)), (r"ثلث(?:ي|ا)", (2, 3)), (r"نصف", (1, 2)), (r"ثلث", (1, 3)), (r"ربع", (1, 4)),
]
# Known demo learning objectives (teacher-verified French text) with their Arabic equivalents.
_OBJECTIVE_AR = {
    "Calculer la fraction d'une quantité.": "حساب كسر من كمّية.",
    "Calculer la fraction d'une quantité (ex. 3/4 de 12).": "حساب كسر من كمّية (مثال: 3/4 من 12).",
    "Partager une collection en parts égales.": "تقسيم مجموعة إلى أجزاء متساوية.",
    "Identifier une fraction représentée.": "تحديد الكسر الممثّل.",
    "Reconnaître si un tout est partagé en parts égales.": "التعرّف على ما إذا كان الكلّ مقسّمًا إلى أجزاء متساوية.",
    "Pratiquer le concept ciblé.": "التمرّن على المفهوم المستهدف.",
}


def _objective_ar(objective: str) -> str:
    """Translate known curriculum objectives; tolerant to trailing punctuation/whitespace."""
    key = (objective or "").strip().rstrip(".")
    for fr, ar in _OBJECTIVE_AR.items():
        if fr.rstrip(".") == key:
            return ar
    return objective


def _L(lang: str, fr: str, ar: str) -> str:
    return ar if lang == "ar" else fr


def _rep_label(lang: str, rep: str | None) -> str:
    table = _LABEL_AR if lang == "ar" else _LABEL
    return table.get(rep or "", rep or "")


def parse_fraction_of_quantity(text: str) -> tuple[int, int, int] | None:
    t = text.lower()
    m = re.search(r"(\d+)\s*/\s*(\d+)\s*(?:de|d')\s*(\d+)", t)
    if m:
        return int(m.group(1)), int(m.group(2)), int(m.group(3))
    for pat, (a, b) in _WORDS:
        m = re.search(pat + r"\s*(?:de|d')\s*(\d+)", t)
        if m:
            return a, b, int(m.group(1))
    m = re.search(r"(\d+)\s*/\s*(\d+)\s*(?:من|العدد)\s*(?:العدد\s*)?(\d+)", text)
    if m:
        return int(m.group(1)), int(m.group(2)), int(m.group(3))
    for pat, (a, b) in _WORDS_AR:
        m = re.search(pat + r"\s*(?:من\s*)?(?:العدد\s*)?(\d+)", text)
        if m:
            return a, b, int(m.group(1))
    return None


def _answer_from_correction(text: str | None) -> str | None:
    if not text:
        return None
    m = re.search(r"=\s*(-?\d+(?:[.,]\d+)?)", text) or re.search(r"(-?\d+(?:[.,]\d+)?)\s*$", text.strip())
    return m.group(1).replace(",", ".") if m else None


def _choose_representation(req: GenerationRequest) -> str:
    if req.target_representation:
        return req.target_representation
    suggested = (req.child.learning_profile or {}).get("suggested_representation")
    if suggested and (req.child.learning_profile or {}).get("evidence_strength") in ("limited", "consistent"):
        return suggested
    acc = set(req.child.required_accommodations) | set(req.child.stated_content_preferences)
    if "concrete_objects" in acc:
        return "objects"
    if "chunked_instructions" in acc or "reduced_distractions" in acc:
        return "step_by_step"
    if "visual_supports" in acc:
        return "diagram"
    if "read_aloud" in acc:
        return "audio"
    return "accessible_text"


class DemoAIService:
    mode = "demo"

    # ------------------------------------------------------------------ extraction
    def extract_assignment(self, *, source, source_mime, correction, correction_mime, manual_text, manual_correction, title_hint):
        warnings = ["Démonstration : extraction préparée à l'avance — le document n'a pas été analysé par une IA."]
        items: list[ExtractedItem] = []
        corr_lines = [line for line in (manual_correction or "").splitlines() if line.strip()]
        if manual_text:
            lines = [line.strip(" -•\t") for line in manual_text.splitlines() if line.strip()]
            for i, q in enumerate(lines):
                parsed = parse_fraction_of_quantity(q)
                ans = _answer_from_correction(corr_lines[i] if i < len(corr_lines) else None)
                uncertain = [] if ans else ["expected_answer"]
                items.append(ExtractedItem(
                    question=q, numbers=[float(x) for x in (parsed or ())],
                    expected_answer=ans, concept_id="fraction_of_quantity" if parsed else None,
                    learning_objective="Calculer la fraction d'une quantité." if parsed else None,
                    difficulty=2, source_page=None,
                    uncertain_fields=uncertain + ([] if parsed else ["concept_id", "learning_objective"]),
                ))
            warnings = ["Démonstration : structuration préparée du texte saisi (sans IA)."]
        else:
            has_corr = bool(correction) or bool(manual_correction)
            items = [
                ExtractedItem(question="Calcule les trois quarts de 12.", numbers=[3, 4, 12],
                              expected_answer="9" if has_corr else None,
                              correction_explanation="12 ÷ 4 = 3 ; 3 × 3 = 9." if has_corr else None,
                              concept_id="fraction_of_quantity", learning_objective="Calculer la fraction d'une quantité.",
                              difficulty=2, source_page=1, uncertain_fields=[] if has_corr else ["expected_answer"]),
                ExtractedItem(question="Calcule la moitié de 10.", numbers=[1, 2, 10],
                              expected_answer="5" if has_corr else None, concept_id="fraction_of_quantity",
                              learning_objective="Calculer la fraction d'une quantité.", difficulty=1, source_page=1,
                              # Deliberately flagged to demonstrate the teacher verification step.
                              uncertain_fields=["numbers"] + ([] if has_corr else ["expected_answer"])),
            ]
        return ExtractionResult(title=title_hint or "Fractions d'une quantité", items=items, provenance="demo_fixture", warnings=warnings)

    # ------------------------------------------------------------------ generation
    def generate_exercise(self, req: GenerationRequest) -> AdaptedExercise:
        lang = req.output_language
        rep = _choose_representation(req)
        item = req.original_item or {}
        question = item.get("question") or ""
        parsed = parse_fraction_of_quantity(question)
        difficulty = req.target_difficulty or int(item.get("difficulty") or 2)
        checks = [ValidationCheck(name="schema", passed=True, detail=_L(lang, "Contrat v1 respecté.", "العقد v1 محترم."))]
        acc = list(dict.fromkeys(req.child.required_accommodations))
        objective = _objective_ar(req.learning_objective) if lang == "ar" else req.learning_objective

        if req.generation_mode != "adaptation" and req.concept_id == "division_sharing":
            n, g = 12, 4
            return self._exercise(req, objective, "objects" if rep == "accessible_text" else rep, 1,
                                  _L(lang, "Partager en groupes égaux", "التقسيم إلى مجموعات متساوية"),
                                  _L(lang, f"Partage {n} pommes en {g} groupes égaux. Combien de pommes dans chaque groupe ?",
                                     f"قسّم {n} تفاحة إلى {g} مجموعات متساوية. كم تفاحة في كلّ مجموعة؟"),
                                  [_L(lang, f"Fais {g} groupes.", f"كوّن {g} مجموعات."),
                                   _L(lang, "Mets une pomme dans chaque groupe, puis recommence.", "ضع تفاحة في كلّ مجموعة، ثمّ أعد من جديد."),
                                   _L(lang, "Compte les pommes d'un groupe.", "احسب تفاحات مجموعة واحدة.")],
                                  {"type": "object_groups", "object": "apple", "total": n, "groups": g, "highlight_groups": 0},
                                  str(n // g), f"{n} ÷ {g} = {n // g}.",
                                  _L(lang, "Exercice de prérequis : partager en parts égales avant de calculer une fraction d'une quantité.",
                                     "تمرين على مكتسب سابق: التقسيم إلى أجزاء متساوية قبل حساب كسر من كمّية."),
                                  acc, checks + [ValidationCheck(name="answer_check", passed=True, detail=_L(lang, "Réponse vérifiée par gabarit de démonstration.", "إجابة متحقَّق منها بقالب تجريبي."))])

        if not parsed:
            expected = str(item.get("expected_answer") or "").strip() or "?"
            return self._exercise(req, objective, "accessible_text", difficulty, _L(lang, "Exercice adapté", "تمرين مكيّف"), question or req.learning_objective,
                                  [s.strip() + "." for s in re.split(r"[.!?؟]", question) if s.strip()][:4], None, expected,
                                  (req.verified_correction if len((req.verified_correction or "").strip()) >= 3
                                   else (_L(lang, f"Réponse attendue : {req.verified_correction}", f"الإجابة المنتظرة: {req.verified_correction}") if (req.verified_correction or "").strip()
                                         else _L(lang, "Voir la correction de l'enseignant.", "انظر إصلاح المعلّم."))),
                                  _L(lang, "Démonstration : reformulation générique (découpage en phrases courtes). Le texte d'origine est conservé.",
                                     "عرض تجريبي: إعادة صياغة عامّة (تقسيم إلى جمل قصيرة). تمّ الحفاظ على النص الأصلي."),
                                  acc, checks + [ValidationCheck(name="teacher_review", passed=False, detail=_L(lang, "Gabarit générique : vérification enseignante requise.", "قالب عامّ: يلزم تحقّق المعلّم."))],
                                  status="requires_review")

        a, b, n = parsed
        if req.generation_mode == "equivalent_practice":
            k = n // b
            n = b * (k + 1 if k < 6 else k - 1)
        elif req.generation_mode == "progression":
            n = b * (n // b + 2)
            difficulty = min(5, difficulty + 1)
        per = n // b
        answer = str(a * per)
        if req.generation_mode == "adaptation":
            verified = str(item.get("expected_answer") or "").strip()
            same = verified == answer
            checks.append(ValidationCheck(name="answer_preserved", passed=same, detail=_L(lang, f"Réponse attendue de l'enseignant : {verified or '—'}.", f"الإجابة المنتظرة من المعلّم: {verified or '—'}.")))
            answer = verified or answer
        else:
            checks.append(ValidationCheck(name="answer_check", passed=True, detail=_L(lang, "Nouvelle réponse vérifiée par gabarit de démonstration.", "إجابة جديدة متحقَّق منها بقالب تجريبي.")))
        frac = f"{a}/{b}"
        title = _L(lang, f"{frac} de {n}", f"{frac} من {n}")
        correction = _L(lang, f"{n} ÷ {b} = {per} ; {per} × {a} = {answer}.", f"{n} ÷ {b} = {per} ؛ {per} × {a} = {answer}.")
        label = _rep_label(lang, rep)
        if req.generation_mode == "adaptation":
            lp = req.child.learning_profile or {}
            if lp.get("suggested_representation") == rep and not req.target_representation:
                why = _L(lang,
                         f"Démonstration : présentation « {label} » choisie d'après le profil d'apprentissage (évaluation initiale : plusieurs activités comparables réussies en autonomie avec ce support). Recommandation provisoire. L'objectif et la réponse restent ceux de l'exercice original.",
                         f"عرض تجريبي: تمّ اختيار طريقة العرض «{label}» انطلاقًا من ملف التعلّم (التقييم الأولي: عدّة أنشطة مماثلة أُنجزت باستقلالية بهذا السند). توصية أولية. يبقى الهدف والإجابة كما في التمرين الأصلي.")
            else:
                why = _L(lang,
                     f"Démonstration : présentation « {label} » choisie à partir des besoins d'accessibilité déclarés et des observations disponibles. L'objectif et la réponse restent ceux de l'exercice original.",
                     f"عرض تجريبي: تمّ اختيار طريقة العرض «{label}» انطلاقًا من احتياجات الإتاحة المصرّح بها والملاحظات المتاحة. يبقى الهدف والإجابة كما في التمرين الأصلي.")
        else:
            why = _L(lang, f"Démonstration : exercice comparable ({label}) avec de nouvelles valeurs.", f"عرض تجريبي: تمرين مماثل ({label}) بقيم جديدة.")
        if rep == "diagram":
            return self._exercise(req, objective, rep, difficulty, title,
                                  _L(lang, f"La barre représente {n} billes partagées en {b} parts égales. Combien de billes y a-t-il dans {a} parts ?",
                                     f"يمثّل الشريط {n} كُرية مقسّمة إلى {b} أجزاء متساوية. كم كُرية توجد في {a} أجزاء؟"), [],
                                  {"type": "fraction_bar", "parts": b, "shaded": a}, answer, correction, why, acc, checks)
        if rep == "objects":
            return self._exercise(req, objective, rep, difficulty, title,
                                  _L(lang, f"Voici {n} pommes rangées en {b} groupes égaux. Combien de pommes y a-t-il dans {a} groupes ?",
                                     f"هذه {n} تفاحة مرتّبة في {b} مجموعات متساوية. كم تفاحة توجد في {a} مجموعات؟"), [],
                                  {"type": "object_groups", "object": "apple", "total": n, "groups": b, "highlight_groups": a}, answer, correction, why, acc, checks)
        if rep == "step_by_step":
            return self._exercise(req, objective, rep, difficulty, title, _L(lang, f"Trouve les {frac} de {n}.", f"أوجد {frac} من العدد {n}."),
                                  [_L(lang, f"Partage {n} en {b} parts égales.", f"قسّم {n} إلى {b} أجزاء متساوية."),
                                   _L(lang, "Compte combien il y a dans une part.", "احسب كم يوجد في جزء واحد."),
                                   _L(lang, f"Prends {a} parts. Combien cela fait-il ?", f"خذ {a} أجزاء. كم يساوي ذلك؟")],
                                  None, answer, correction, why, acc, checks)
        if rep == "audio":
            return self._exercise(req, objective, rep, difficulty, title,
                                  _L(lang, f"Écoute la consigne. Combien font les {frac} de {n} ?", f"استمع إلى التعليمة. كم يساوي {frac} من العدد {n}؟"),
                                  [], None, answer, correction, why, acc, checks,
                                  audio=_L(lang, f"Tu as {n} billes. Partage-les en {b} parts égales. Combien de billes y a-t-il dans {a} parts ?",
                                           f"لديك {n} كُرية. قسّمها إلى {b} أجزاء متساوية. كم كُرية توجد في {a} أجزاء؟"))
        return self._exercise(req, objective, "accessible_text", difficulty, title,
                              _L(lang, f"Tu as {n} billes. Trouve les {frac} de {n}.", f"لديك {n} كُرية. أوجد {frac} من العدد {n}."),
                              [], None, answer, correction, why, acc, checks)

    def _exercise(self, req, objective, rep, difficulty, title, instruction, steps, visual, answer, correction, why, acc, checks, status=None, audio=None):
        lang = req.output_language
        ok = all(c.passed for c in checks)
        refs = []
        if req.original_item and req.original_item.get("id"):
            refs.append({"kind": "original_assignment", "id": str(req.original_item["id"]), "title": req.original_item.get("question", "")[:150] or "Exercice original"})
        refs.append({"kind": "concept", "id": req.concept_id, "title": req.concept_id})
        for rid in req.resource_ids[:2]:
            refs.append({"kind": "curriculum_resource", "id": rid, "title": _L(lang, "Ressource de la bibliothèque", "مورد من المكتبة")})
        return AdaptedExercise(
            concept_id=req.concept_id, learning_objective=objective, generation_mode=req.generation_mode,
            representation=rep, difficulty=difficulty, language=lang, title=title, instruction=instruction,
            steps=steps, visual=visual, response={"type": "short_answer", "placeholder": _L(lang, "Ta réponse", "إجابتك")},
            audio_script=audio or instruction,
            hints=[_L(lang, "Commence par partager en parts égales.", "ابدأ بالتقسيم إلى أجزاء متساوية.")] if steps == [] else [],
            expected_answer=answer, correction_explanation=correction, adaptation_rationale=why, accommodations_applied=acc,
            source_references=refs,
            validation=ValidationReport(status=status or ("passed" if ok else "requires_review"), checks=checks, validated_by="demo_fixture"),
        )

    # ------------------------------------------------------------------ recommendation
    def recommend(self, req: RecommendationRequest) -> Recommendation:
        lang = req.output_language
        concept = req.current_concept_id
        hist = [h for h in req.history if h.concept_id == concept]
        obs: list[SupportingObservation] = []
        if req.trigger == "assessment_completed" or not req.attempt:
            ok = [o for o in req.assessment_observations if o.get("outcome") == "correct"]
            if len(req.assessment_observations) < 3:
                n_obs = len(req.assessment_observations)
                return Recommendation(action="REQUEST_ADDITIONAL_OBSERVATION", target_concept_id=concept,
                                      explanation=_L(lang, "Pas encore assez d'observations pour tirer une conclusion. Une autre courte activité aidera.",
                                                     "لا توجد بعدُ ملاحظات كافية لاستخلاص نتيجة. سيساعد نشاط قصير آخر."), provenance="demo_fixture",
                                      supporting_observations=[SupportingObservation(kind="assessment", text=_L(lang, f"{n_obs} mission(s) observée(s).", f"عدد المهامّ الملاحَظة: {n_obs}."))])
            for o in req.assessment_observations:
                outcome = o.get("outcome")
                state = (_L(lang, "réussie", "أُنجزت بنجاح") if outcome == "correct"
                         else _L(lang, "passée", "تمّ تخطّيها") if outcome in ("skipped", "unclear")
                         else _L(lang, "à retravailler", "تحتاج إلى مزيد من التمرّن"))
                helped = _L(lang, " avec aide", " مع مساعدة") if o.get("help_requested") else ""
                text = _L(lang, f"Mission « {_rep_label(lang, o.get('representation'))} » : {state}{helped}",
                          f"مهمّة «{_rep_label(lang, o.get('representation'))}»: {state}{helped}")
                obs.append(SupportingObservation(kind="assessment", text=text, source_id=o.get("id")))
            best = next((o["representation"] for o in ok if not o.get("help_requested")), None) or (ok[0]["representation"] if ok else None)
            rep = best or (req.child.required_accommodations and "diagram") or "accessible_text"
            return Recommendation(action="KEEP_CURRENT_FORMAT" if best else "TRY_ALTERNATIVE_FORMAT", target_concept_id=concept, representation=rep, difficulty=1,
                                  supporting_observations=obs, provenance="demo_fixture",
                                  explanation=(_L(lang, f"Profil provisoire : les premières réussites ont été observées avec « {_rep_label(lang, rep)} ». C'est une observation initiale, pas une conclusion.",
                                                  f"ملفّ مؤقّت: لوحظت أولى النجاحات مع «{_rep_label(lang, rep)}». هذه ملاحظة أولية وليست نتيجة نهائية.") if best else
                                               _L(lang, "Les premières missions n'ont pas encore montré de présentation plus confortable. Proposer d'autres présentations accessibles.",
                                                  "لم تُظهر المهامّ الأولى بعدُ طريقة عرض أكثر راحة. نقترح تجربة طرق عرض ميسّرة أخرى.")))

        att = req.attempt
        rep = att.representation
        if att.is_correct and att.assistance == "independent":
            distinct = {h.exercise_ref for h in hist if h.is_correct and h.assistance == "independent" and h.difficulty == att.difficulty}
            n = len(distinct)
            obs.append(SupportingObservation(kind="attempt", text=_L(lang, f"{n} réussite(s) en autonomie sur des exercices comparables distincts (difficulté {att.difficulty}).",
                                                                       f"{n} نجاح باستقلالية في تمارين مماثلة مختلفة (الصعوبة {att.difficulty})."), source_id=att.attempt_id))
            if n >= 3:
                return Recommendation(action="INCREASE_DIFFICULTY", target_concept_id=concept, representation=rep, difficulty=min(5, att.difficulty + 1), supporting_observations=obs,
                                      explanation=_L(lang, f"Prêt à essayer un exercice un peu plus difficile, sous réserve de la validation de l'enseignant ({n} réussites autonomes sur des exercices différents).",
                                                     f"مستعدّ لتجربة تمرين أصعب قليلًا، بعد مصادقة المعلّم ({n} نجاحات باستقلالية في تمارين مختلفة)."),
                                      requires_teacher_review=True, provenance="demo_fixture",
                                      next_exercise=NextExerciseRequest(generation_mode="progression", concept_id=concept, representation=rep, difficulty=min(5, att.difficulty + 1)))
            return Recommendation(action="GENERATE_EQUIVALENT_PRACTICE", target_concept_id=concept, representation=rep, difficulty=att.difficulty, supporting_observations=obs,
                                  explanation=_L(lang, f"Réussi en autonomie avec « {_rep_label(lang, rep)} ». Un exercice comparable de consolidation est proposé avant d'augmenter la difficulté.",
                                                 f"نجاح باستقلالية مع «{_rep_label(lang, rep)}». نقترح تمرينًا مماثلًا للتثبيت قبل رفع الصعوبة."), provenance="demo_fixture",
                                  next_exercise=NextExerciseRequest(generation_mode="equivalent_practice", concept_id=concept, representation=rep, difficulty=att.difficulty))
        if att.is_correct:
            obs.append(SupportingObservation(kind="attempt", text=_L(lang, f"Réussi avec de l'aide ({att.assistance}). Une réussite aidée n'équivaut pas à une réussite autonome.",
                                                                       "نجاح مع مساعدة. النجاح بمساعدة لا يعادل النجاح باستقلالية."), source_id=att.attempt_id))
            return Recommendation(action="KEEP_CURRENT_FORMAT", target_concept_id=concept, representation=rep, difficulty=att.difficulty, supporting_observations=obs,
                                  explanation=_L(lang, f"Garder la présentation « {_rep_label(lang, rep)} » et proposer un exercice comparable pour observer si l'aide reste nécessaire.",
                                                 f"نحافظ على طريقة العرض «{_rep_label(lang, rep)}» ونقترح تمرينًا مماثلًا لملاحظة ما إذا كانت المساعدة لا تزال ضرورية."), provenance="demo_fixture",
                                  next_exercise=NextExerciseRequest(generation_mode="equivalent_practice", concept_id=concept, representation=rep, difficulty=att.difficulty))
        fails = [h for h in hist[-6:] if h.is_correct is not True]
        reps_failed = {h.representation for h in fails}
        obs.append(SupportingObservation(kind="attempt", text=_L(lang, f"{len(fails)} essai(s) récent(s) non réussi(s) sur ce concept, avec {len(reps_failed)} présentation(s) différente(s).",
                                                                   f"{len(fails)} محاولات حديثة غير ناجحة في هذا المفهوم، مع {len(reps_failed)} طرق عرض مختلفة."), source_id=att.attempt_id))
        if len(fails) >= 4:
            return Recommendation(action="REQUEST_TEACHER_REVIEW", target_concept_id=concept, representation=rep, difficulty=att.difficulty, supporting_observations=obs, requires_teacher_review=True,
                                  explanation=_L(lang, "Les difficultés persistent malgré plusieurs présentations accessibles. Plutôt que de générer d'autres exercices, l'avis de l'enseignant est demandé.",
                                                 "تستمرّ الصعوبات رغم تجربة عدّة طرق عرض ميسّرة. بدل توليد تمارين أخرى، نطلب رأي المعلّم."), provenance="demo_fixture")
        if len(reps_failed) >= 2 and concept in _FIXTURE_PREREQ:
            pre = _FIXTURE_PREREQ[concept]
            obs.append(SupportingObservation(kind="graph", text=_L(lang, f"Prérequis du concept : {pre} (relation PREREQUISITE).", f"مكتسب سابق للمفهوم: {pre} (علاقة PREREQUISITE).")))
            return Recommendation(action="PRACTICE_PREREQUISITE", target_concept_id=pre, representation="objects", difficulty=1, supporting_observations=obs,
                                  explanation=_L(lang, "Les difficultés apparaissent avec plusieurs présentations. Un court exercice sur le prérequis « partager en parts égales » aidera à vérifier cette étape, puis on reviendra à l'objectif initial.",
                                                 "تظهر الصعوبات مع عدّة طرق عرض. سيساعد تمرين قصير على المكتسب السابق «التقسيم إلى أجزاء متساوية» في التحقّق من هذه الخطوة، ثمّ نعود إلى الهدف الأصلي."),
                                  provenance="demo_fixture", next_exercise=NextExerciseRequest(generation_mode="equivalent_practice", concept_id=pre, representation="objects", difficulty=1))
        order = ["objects", "diagram", "step_by_step", "accessible_text"]
        alt = next((r for r in order if r not in reps_failed and r != rep), "diagram")
        return Recommendation(action="TRY_ALTERNATIVE_FORMAT", target_concept_id=concept, representation=alt, difficulty=att.difficulty, supporting_observations=obs,
                              explanation=_L(lang, f"Garder le même objectif et la même difficulté, mais essayer la présentation « {_rep_label(lang, alt)} ». La difficulté n'est pas réduite après un seul essai.",
                                             f"نحافظ على نفس الهدف ونفس الصعوبة، لكن نجرّب طريقة العرض «{_rep_label(lang, alt)}». لا تُخفَّض الصعوبة بعد محاولة واحدة."),
                              provenance="demo_fixture", next_exercise=NextExerciseRequest(generation_mode="equivalent_practice", concept_id=concept, representation=alt, difficulty=att.difficulty))

    # ------------------------------------------------------------------ summaries
    def summarize_observations(self, child_ref, observations, language):
        lang = language
        if not observations:
            return TextSummary(summary=_L(lang, "Aucune observation partagée pour le moment.", "لا توجد ملاحظات مشتركة حاليًا."), provenance="demo_fixture")
        quotes = " ".join(f"« {o['content'][:120]} »" for o in observations[:3])
        text = " ".join(o["content"].lower() for o in observations)
        has_concrete = any(w in text for w in ("objet", "pomme", "concret", "manipul", "تفاح", "أشياء", "ملموس"))
        return TextSummary(
            summary=_L(lang, f"Résumé de démonstration (non généré par IA) des observations : {quotes}",
                       f"ملخّص تجريبي (غير مولّد بالذكاء الاصطناعي) للملاحظات: {quotes}"),
            suggested_action=(_L(lang, "Essayer un problème comparable avec une représentation visuelle ou concrète, en gardant le même objectif mathématique.",
                                 "تجربة مسألة مماثلة بتمثيل بصري أو ملموس، مع الحفاظ على نفس الهدف الرياضي.") if has_concrete else
                              _L(lang, "Continuer à noter des observations comparables avant de modifier les adaptations.",
                                 "مواصلة تدوين ملاحظات مماثلة قبل تعديل التكييفات.")),
            source_ids=[o["id"] for o in observations[:3]], provenance="demo_fixture")

    def weekly_summary(self, child_ref, facts, language):
        lang = language
        done, indep = facts.get("completed", 0), facts.get("independent_successes", 0)
        helpful = facts.get("helpful_representation")
        parts = [_L(lang, f"Cette semaine : {done} activité(s) terminée(s), dont {indep} réussie(s) en autonomie.",
                    f"هذا الأسبوع: {done} نشاط مكتمل، منها {indep} بنجاح وباستقلالية.")]
        if helpful:
            parts.append(_L(lang, f"Les meilleurs résultats ont été observés avec « {_rep_label(lang, helpful)} » (observation, pas une conclusion).",
                            f"لوحظت أفضل النتائج مع «{_rep_label(lang, helpful)}» (ملاحظة وليست نتيجة نهائية)."))
        if facts.get("current_objective"):
            parts.append(_L(lang, f"Objectif en cours : {facts['current_objective']}.", f"الهدف الحالي: {facts['current_objective']}."))
        return TextSummary(summary=" ".join(parts) + _L(lang, " (Résumé de démonstration généré par gabarit.)", " (ملخّص تجريبي مولّد بقالب.)"),
                           suggested_action=(_L(lang, "À la maison : partagez des objets du quotidien (fruits, crayons) en parts égales.",
                                                "في المنزل: قسّموا أشياء من الحياة اليومية (فواكه، أقلام) إلى أجزاء متساوية.") if done else None),
                           provenance="demo_fixture")

    def extract_answer(self, *, photo, mime, expected_format):
        return AnswerExtraction(proposed_answer=None, confidence_note="Démonstration : la reconnaissance de l'écriture n'est pas disponible. Saisissez la réponse manuellement.", provenance="demo_fixture")

    def health(self):
        return {"mode": "demo", "reachable": True, "note": "Fixtures locales de démonstration — aucune IA en direct."}
