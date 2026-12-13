"""Individual Learning Profile — computed deterministically from stored observations.

No global score, no severity score, no mastery probability, no learning-style label.
Every statement carries its `source` (observed | parent_reported | specialist | ai_suggestion |
not_assessed) and the ids of the observations that support it. Counts are computed here,
never by an LLM. Texts are produced in both French and Arabic so reports can be generated in
either language from the same profile version.
"""
from __future__ import annotations

from collections import Counter, defaultdict

from app.db import now_iso
from app.services.assessment.bank import FORMAT_TO_REPRESENTATION, GAME_META, WORLDS, L
from app.services.assessment.engine import is_independent_success, is_valid

REP_TO_FORMAT = {v: k for k, v in FORMAT_TO_REPRESENTATION.items()}
REP_TO_FORMAT["standard_text"] = "text"
MIN_COMPARABLE = 2

DOMAIN_LABELS = {
    "attention_instructions": L("Suivre des consignes et tâches d'attention", "اتّباع التعليمات ومهامّ الانتباه"),
    "memory_sequencing": L("Mémoire et mise en ordre", "الذاكرة والترتيب"),
    "visual_spatial": L("Perception visuelle et tâches spatiales", "الإدراك البصري والمهامّ المكانية"),
    "planning_organization": L("Planification et organisation", "التخطيط والتنظيم"),
    "functional_interaction": L("Interaction avec l'écran et activités d'écriture (optionnelles)", "التفاعل مع الشاشة وأنشطة الكتابة (اختيارية)"),
    "school_competencies": L("Compétences scolaires (mathématiques)", "الكفايات المدرسية (الرياضيات)"),
}
GAME_LABELS = {
    "find_object": L("Trouver l'objet caché", "العثور على الشيء المخفي"),
    "follow_path": L("Suivre le chemin (consigne en étapes)", "اتّباع الطريق (تعليمة بخطوات)"),
    "sequence_recall": L("Retenir la suite d'objets", "تذكّر سلسلة الأشياء"),
    "memory_pairs": L("Paires d'animaux", "أزواج الحيوانات"),
    "shape_match": L("Trouver la forme identique", "إيجاد الشكل المطابق"),
    "schoolbag": L("Préparer le cartable (simulation)", "تجهيز المحفظة (محاكاة)"),
    "story_order": L("Remettre l'histoire en ordre", "ترتيب أحداث القصّة"),
    "connect_stars": L("Relier les étoiles", "ربط النجوم"),
    "math_task": L("Problème de mathématiques", "مسألة رياضيات"),
}
FORMAT_LABELS = {
    "text": L("texte accessible", "نص ميسّر"), "illustration": L("illustration", "رسم توضيحي"),
    "manipulation": L("objets à manipuler", "أشياء للتحريك"), "audio": L("consigne audio", "تعليمة صوتية"),
    "steps": L("étapes guidées", "خطوات موجّهة"), "diagram": L("schéma", "رسم تخطيطي"),
}
STATUS_LABELS = {
    "completed_independently": L("Réalisé en autonomie", "أُنجز باستقلالية"),
    "completed_after_clarification": L("Réalisé après une précision de consigne", "أُنجز بعد توضيح التعليمة"),
    "completed_with_hint": L("Réalisé avec un indice", "أُنجز بمساعدة تلميح"),
    "completed_with_substantial_assistance": L("Réalisé avec beaucoup d'aide", "أُنجز بمساعدة كبيرة"),
    "answer_supplied_by_adult": L("Réponse donnée par l'adulte", "الإجابة قدّمها الراشد"),
    "skipped": L("Passé (non compté comme un échec)", "تمّ تخطّيه (لا يُحتسب إخفاقًا)"),
    "not_completed": L("Non terminé (non compté comme un échec)", "لم يكتمل (لا يُحتسب إخفاقًا)"),
    "not_applicable": L("Non applicable", "غير منطبق"),
    "not_assessed": L("Non évalué", "لم يُقيَّم"),
}
ACCOMMODATION_LABELS = {
    "larger_text": L("Texte plus grand", "نص أكبر"), "short_instructions": L("Consignes courtes", "تعليمات قصيرة"),
    "audio_instructions": L("Consignes audio", "تعليمات صوتية"), "visual_examples": L("Exemples visuels", "أمثلة بصرية"),
    "reduced_distractions": L("Moins de distractions visuelles", "تقليل المشتّتات البصرية"),
    "reduced_animations": L("Animations réduites", "تقليل الحركة"), "extra_time": L("Temps supplémentaire", "وقت إضافي"),
    "alternative_interaction": L("Autre mode d'interaction", "طريقة تفاعل بديلة"),
    "pointer_help": L("Aide pour la souris ou l'écran tactile", "مساعدة في استعمال الفأرة أو الشاشة"),
    "hearing_accommodation": L("Aménagement auditif existant", "تكييف سمعي قائم"),
    "visual_accommodation": L("Aménagement visuel existant", "تكييف بصري قائم"), "breaks": L("Pauses", "فترات راحة"),
    "visual_supports": L("Illustrations et schémas", "رسوم وصور توضيحية"), "concrete_objects": L("Objets concrets", "أشياء ملموسة"),
    "chunked_instructions": L("Consignes découpées en étapes", "تعليمات مجزّأة إلى خطوات"),
    "replay_instructions": L("Possibilité de réécouter ou de redemander la consigne", "إمكانية إعادة الاستماع إلى التعليمة أو طلبها من جديد"),
    "audio_optional": L("Audio optionnel", "صوت اختياري"), "readable_spacing": L("Espacement confortable", "تباعد مريح"),
}
PRIORITY_LABELS = {
    "understanding_lessons": L("Mieux comprendre les leçons", "فهم الدروس بشكل أفضل"),
    "homework_independence": L("Faire ses devoirs plus en autonomie", "إنجاز الواجبات باستقلالية أكبر"),
    "reading_accessibility": L("Rendre la lecture plus accessible", "تيسير القراءة"),
    "math_understanding": L("Mieux comprendre les mathématiques", "فهم الرياضيات بشكل أفضل"),
    "organization": L("Mieux s'organiser", "تنظيم أفضل"), "confidence": L("Prendre confiance", "تعزيز الثقة بالنفس"),
    "participation": L("Participer davantage en classe", "المشاركة أكثر في القسم"),
    "accommodations": L("Trouver des aménagements adaptés", "إيجاد تكييفات مناسبة"),
}
DIFFICULTY_LABELS = {
    "reading_instructions": L("Lire les consignes", "قراءة التعليمات"), "written_info": L("Comprendre l'écrit", "فهم المكتوب"),
    "oral_instructions": L("Comprendre les consignes orales", "فهم التعليمات الشفوية"), "math": L("Mathématiques", "الرياضيات"),
    "writing": L("Écrire", "الكتابة"), "copying_board": L("Copier au tableau", "النقل من السبّورة"),
    "organizing_materials": L("Organiser son matériel", "تنظيم الأدوات"), "homework_completion": L("Terminer les devoirs", "إتمام الواجبات"),
    "remembering_instructions": L("Retenir les consignes", "تذكّر التعليمات"), "multi_step": L("Suivre plusieurs étapes", "اتّباع عدّة خطوات"),
    "engagement": L("Rester engagé dans une activité", "البقاء منخرطًا في النشاط"), "changes": L("Gérer les changements imprévus", "التعامل مع التغييرات المفاجئة"),
    "asking_help": L("Demander de l'aide", "طلب المساعدة"), "participation": L("Participer aux activités", "المشاركة في الأنشطة"),
}


def _t(fr: str, ar: str) -> dict:
    return {"fr": fr, "ar": ar}


def _stmt(code: str, text: dict, source: str, evidence: list[str] | None = None, **extra) -> dict:
    return {"code": code, "text": text, "source": source, "evidence_ids": evidence or [], **extra}


def coverage(obs: list[dict]) -> list[dict]:
    out = []
    for w in WORLDS:
        mine = [o for o in obs if o["world_id"] == w["id"]]
        st = Counter(o["completion_status"] for o in mine)
        valid = [o for o in mine if is_valid(o)]
        indep = [o for o in valid if is_independent_success(o)]
        assisted = [o for o in valid if o["completion_status"] not in ("completed_independently",)]
        explored = "not_explored" if not valid else ("fully" if len(valid) >= 2 else "partially")
        out.append({"world": w["id"], "domain": w["domain"], "label": DOMAIN_LABELS[w["domain"]], "world_title": w["title"],
                    "activities": len(mine), "valid": len(valid), "independent_successes": len(indep),
                    "assisted": len(assisted), "skipped": st.get("skipped", 0) + st.get("not_completed", 0),
                    "not_assessed": st.get("not_assessed", 0) + st.get("not_applicable", 0), "explored": explored,
                    "games": sorted({o["activity_type"] for o in mine})})
    return out


def format_observations(obs: list[dict], attempts: list[dict] | None = None) -> list[dict]:
    groups: dict[tuple, dict] = {}

    def g(fmt, concept, source):
        key = (fmt, concept, source)
        return groups.setdefault(key, {"format": fmt, "representation": FORMAT_TO_REPRESENTATION.get(fmt, fmt), "concept_id": concept,
                                       "source": source, "comparable_activities": 0, "independent_successes": 0, "assisted_attempts": 0,
                                       "unsuccessful": 0, "skipped": 0, "not_assessed": 0, "difficulties": set(), "evidence_ids": []})

    for o in obs:
        if o["world_id"] != "treasure":
            continue
        row = g(o["presentation_format"], (o.get("details") or {}).get("concept_id") or "math", "initial_assessment")
        row["evidence_ids"].append(o["id"])
        st = o["completion_status"]
        if st in ("skipped", "not_completed"):
            row["skipped"] += 1
            continue
        if st in ("not_assessed", "not_applicable"):
            row["not_assessed"] += 1
            continue
        row["comparable_activities"] += 1
        row["difficulties"].add(int(o["difficulty"]))
        if is_independent_success(o):
            row["independent_successes"] += 1
        elif o.get("is_correct") and st != "answer_supplied_by_adult":
            row["assisted_attempts"] += 1
        else:
            row["unsuccessful"] += 1
    for a in attempts or []:
        fmt = REP_TO_FORMAT.get(a.get("representation"), a.get("representation"))
        row = g(fmt, a.get("concept_id"), "homework")
        row["evidence_ids"].append(a["id"])
        row["comparable_activities"] += 1
        row["difficulties"].add(int(a.get("difficulty") or 1))
        if a.get("is_correct") and a.get("assistance") == "independent" and a.get("answer_source") != "adult":
            row["independent_successes"] += 1
        elif a.get("is_correct"):
            row["assisted_attempts"] += 1
        else:
            row["unsuccessful"] += 1
    out = []
    for row in groups.values():
        row["difficulties"] = sorted(row["difficulties"])
        n = row["comparable_activities"]
        row["limitation"] = (_t("Aucune observation valide.", "لا توجد ملاحظة صالحة.") if n == 0 else
                             _t(f"Seulement {n} activité(s) comparable(s) : observation provisoire.",
                                f"عدد الأنشطة المماثلة {n} فقط: ملاحظة أولية.") if n < 3 else
                             _t("Observation à confirmer lors des prochains devoirs.", "ملاحظة يجب تأكيدها في الواجبات القادمة."))
        out.append(row)
    order = ["text", "illustration", "manipulation", "audio", "steps"]
    out.sort(key=lambda r: (r["source"] != "initial_assessment", order.index(r["format"]) if r["format"] in order else 9))
    return out


def _sum_fmt(fobs: list[dict], fmts: set[str], key: str) -> int:
    return sum(r[key] for r in fobs if r["format"] in fmts)


def build_profile(*, child: dict, session: dict | None, obs: list[dict], questionnaire: dict, prefs: dict,
                  attempts: list[dict] | None = None, kind: str = "initial_baseline", version: int = 1) -> dict:
    q = questionnaire or {}
    ctx = q.get("context") or {}
    strengths_q = q.get("strengths") or {}
    fobs = format_observations(obs, attempts)
    cov = coverage(obs)
    status_counts = Counter(o["completion_status"] for o in obs)
    valid = [o for o in obs if is_valid(o)]
    by_game: dict[str, list[dict]] = defaultdict(list)
    for o in valid:
        by_game[o["activity_type"]].append(o)

    strengths, difficulties, helpful, not_assessed, limitations = [], [], [], [], []

    # ---- observed strengths / difficulties per game (non-treasure)
    for game, items in by_game.items():
        if game == "math_task":
            continue
        lab = GAME_LABELS[game]
        indep = [o for o in items if is_independent_success(o)]
        ids = [o["id"] for o in items]
        if indep:
            hi = max(int(o["difficulty"]) for o in indep)
            strengths.append(_stmt(f"strength.{game}", _t(
                f"« {lab['fr']} » : {len(indep)} activité(s) sur {len(items)} réalisée(s) en autonomie (niveau {hi}).",
                f"«{lab['ar']}»: أُنجز {len(indep)} من {len(items)} نشاط باستقلالية (المستوى {hi})."), "observed", [o["id"] for o in indep],
                domain=GAME_META[game]["world"]))
        rest = [o for o in items if not is_independent_success(o)]
        if rest:
            helped = [o for o in rest if o["completion_status"] != "completed_independently"]
            difficulties.append(_stmt(f"difficulty.{game}", _t(
                f"« {lab['fr']} » : {len(rest)} activité(s) sur {len(items)} réalisée(s) avec de l'aide ou avec une réponse différente de celle attendue"
                + (f" (dont {len(helped)} avec une aide)" if helped else "") + ". D'autres observations aideront à préciser les consignes les plus accessibles.",
                f"«{lab['ar']}»: {len(rest)} من {len(items)} نشاط أُنجز بمساعدة أو بإجابة مختلفة عن المنتظرة"
                + (f" (منها {len(helped)} بمساعدة)" if helped else "") + ". ستساعد ملاحظات أخرى على تحديد التعليمات الأيسر."),
                "observed", ids, domain=GAME_META[game]["world"]))

    # ---- treasure: formats
    text_fmt = {"text"}
    visual = {"illustration", "manipulation"}
    t_valid = _sum_fmt(fobs, text_fmt, "comparable_activities")
    t_indep = _sum_fmt(fobs, text_fmt, "independent_successes")
    v_indep = _sum_fmt(fobs, visual, "independent_successes")
    v_valid = _sum_fmt(fobs, visual, "comparable_activities")
    s_indep = _sum_fmt(fobs, {"steps"}, "independent_successes")
    a_indep = _sum_fmt(fobs, {"audio"}, "independent_successes")
    treasure_ids = [o["id"] for o in obs if o["world_id"] == "treasure"]
    for r in fobs:
        if r["independent_successes"] and r["source"] == "initial_assessment":
            fl = FORMAT_LABELS[r["format"]]
            strengths.append(_stmt(f"strength.math.{r['format']}", _t(
                f"Mathématiques présentées avec {fl['fr']} : {r['independent_successes']} sur {r['comparable_activities']} réussie(s) en autonomie.",
                f"رياضيات معروضة بـ{fl['ar']}: {r['independent_successes']} من {r['comparable_activities']} بنجاح وباستقلالية."),
                "observed", r["evidence_ids"], domain="treasure"))
    if t_valid and t_indep < t_valid:
        difficulties.append(_stmt("difficulty.math.text", _t(
            f"Activités mathématiques écrites : {t_valid - t_indep} sur {t_valid} ont demandé une précision ou une aide.",
            f"الأنشطة الرياضية المكتوبة: {t_valid - t_indep} من {t_valid} احتاجت إلى توضيح أو مساعدة."), "observed",
            [i for r in fobs if r["format"] == "text" for i in r["evidence_ids"]], domain="treasure"))

    suggested_rep = None
    evidence_strength = "insufficient"
    if t_valid and t_indep < t_valid and v_indep:
        best = max((r for r in fobs if r["format"] in visual), key=lambda r: r["independent_successes"])
        code = "concrete_objects" if best["format"] == "manipulation" else "visual_supports"
        ev = _t(f"{v_indep} activité(s) illustrée(s) ou manipulée(s) réussie(s) en autonomie ; {t_valid - t_indep} activité(s) écrite(s) comparable(s) avec aide.",
                f"{v_indep} نشاط مصوَّر أو بالتحريك أُنجز باستقلالية؛ {t_valid - t_indep} نشاط مكتوب مماثل احتاج إلى مساعدة.")
        helpful.append(_stmt(code, ACCOMMODATION_LABELS[code], "observed", treasure_ids, evidence_text=ev))
        if v_indep >= MIN_COMPARABLE:
            suggested_rep = best["representation"]
            evidence_strength = "limited"
        else:
            evidence_strength = "to_explore"
    if t_valid and t_indep < t_valid and s_indep:
        helpful.append(_stmt("chunked_instructions", ACCOMMODATION_LABELS["chunked_instructions"], "observed", treasure_ids,
                             evidence_text=_t(f"{s_indep} activité(s) en étapes guidées réussie(s) en autonomie (l'aide par étapes change le niveau d'autonomie demandé).",
                                              f"{s_indep} نشاط بخطوات موجّهة أُنجز باستقلالية (التوجيه بالخطوات يغيّر مستوى الاستقلالية المطلوب).")))
    if t_valid and t_indep < t_valid and a_indep:
        helpful.append(_stmt("audio_optional", ACCOMMODATION_LABELS["audio_optional"], "observed", treasure_ids,
                             evidence_text=_t(f"{a_indep} activité(s) avec consigne audio réussie(s) en autonomie.", f"{a_indep} نشاط بتعليمة صوتية أُنجز باستقلالية.")))
    replay_success = [o for o in valid if o.get("instruction_replays", 0) >= 1 and o.get("is_correct")]
    if replay_success:
        helpful.append(_stmt("replay_instructions", ACCOMMODATION_LABELS["replay_instructions"], "observed", [o["id"] for o in replay_success],
                             evidence_text=_t(f"{len(replay_success)} activité(s) réussie(s) après avoir réécouté ou redemandé la consigne.",
                                              f"{len(replay_success)} نشاط أُنجز بعد إعادة الاستماع إلى التعليمة أو طلبها.")))
    clar = [o for o in valid if o["completion_status"] == "completed_after_clarification"]
    if len(clar) >= 2:
        helpful.append(_stmt("short_instructions", ACCOMMODATION_LABELS["short_instructions"], "observed", [o["id"] for o in clar],
                             evidence_text=_t(f"{len(clar)} activité(s) réalisée(s) après une précision de consigne.", f"{len(clar)} نشاط أُنجز بعد توضيح التعليمة.")))
    for code in q.get("accessibility") or []:
        if code in ACCOMMODATION_LABELS and code not in {h["code"] for h in helpful}:
            helpful.append(_stmt(code, ACCOMMODATION_LABELS[code], "parent_reported", [],
                                 evidence_text=_t("Besoin déclaré par le parent — maintenu pendant toute l'évaluation.", "احتياج صرّح به الوليّ — بقي مفعّلًا طوال التقييم.")))

    # ---- parent-reported strengths & interests
    interests = [x for x in (strengths_q.get("interests") or []) + (child.get("interests") or []) if x]
    if interests:
        uniq = list(dict.fromkeys(interests))[:6]
        strengths.append(_stmt("strength.interests", _t("Intérêts déclarés : " + ", ".join(uniq) + ".", "اهتمامات مصرّح بها: " + "، ".join(uniq) + "."), "parent_reported"))
    if strengths_q.get("independent_activities"):
        strengths.append(_stmt("strength.independent", _t("Activités réalisées seul(e) selon le parent : " + strengths_q["independent_activities"],
                                                          "أنشطة يُنجزها بمفرده حسب الوليّ: " + strengths_q["independent_activities"]), "parent_reported"))
    if strengths_q.get("home_strategies"):
        strengths.append(_stmt("strength.strategies", _t("Stratégies qui fonctionnent à la maison : " + strengths_q["home_strategies"],
                                                         "استراتيجيات ناجحة في المنزل: " + strengths_q["home_strategies"]), "parent_reported"))

    # ---- not assessed
    for c in cov:
        if c["explored"] == "not_explored":
            not_assessed.append(_stmt(f"not_assessed.{c['world']}", _t(f"{c['label']['fr']} : non exploré pendant cette session.",
                                                                        f"{c['label']['ar']}: لم يُستكشف خلال هذه الجلسة."), "not_assessed"))
    not_assessed.append(_stmt("not_assessed.graphomotor", _t(
        "Tenue du crayon, pression, posture et coordination motrice globale : non évaluables par ces activités numériques.",
        "مسك القلم والضغط والجلسة والتآزر الحركي العام: لا يمكن تقييمها بهذه الأنشطة الرقمية."), "not_assessed"))

    # ---- limitations
    n_valid = len(valid)
    limitations.append(_stmt("limit.count", _t(f"{n_valid} activité(s) observée(s) valide(s) au total : les conclusions restent provisoires.",
                                                 f"{n_valid} نشاط ملاحَظ صالح في المجموع: تبقى الاستنتاجات أولية."), "observed"))
    if status_counts.get("answer_supplied_by_adult"):
        limitations.append(_stmt("limit.adult_answers", _t(f"{status_counts['answer_supplied_by_adult']} réponse(s) donnée(s) par l'adulte : non comptée(s) comme réussite autonome.",
                                                           f"{status_counts['answer_supplied_by_adult']} إجابة قدّمها الراشد: لا تُحتسب نجاحًا مستقلًّا."), "observed"))
    skipped = status_counts.get("skipped", 0) + status_counts.get("not_completed", 0)
    if skipped:
        limitations.append(_stmt("limit.skipped", _t(f"{skipped} activité(s) passée(s) ou non terminée(s) : elles ne sont pas comptées comme des échecs.",
                                                     f"{skipped} نشاط تمّ تخطّيه أو لم يكتمل: لا يُحتسب إخفاقًا."), "observed"))
    if v_valid and t_valid:
        limitations.append(_stmt("limit.scaffolding", _t("Les présentations guidées (étapes, manipulation) modifient le niveau d'autonomie demandé : elles ne sont pas comparées comme des tâches équivalentes.",
                                                         "العروض الموجّهة (الخطوات، التحريك) تغيّر مستوى الاستقلالية المطلوب: لا تُقارن كمهامّ متكافئة."), "observed"))

    # ---- preferences (declared, kept separate from performance)
    prefs_out = []
    comfort = (session or {}).get("comfort_preferences") or {}
    if (session or {}).get("display_mode") == "calm" or comfort.get("chosen_screen") == "calm":
        prefs_out.append(_stmt("pref.calm", _t("A choisi le mode calme.", "اختار الوضع الهادئ."), "declared"))
    elif comfort.get("chosen_screen") == "adventure":
        prefs_out.append(_stmt("pref.adventure", _t("A choisi l'écran illustré « Aventure ».", "اختار الشاشة المصوّرة «المغامرة»."), "declared"))
    if comfort.get("wants_audio"):
        prefs_out.append(_stmt("pref.audio", _t("A demandé les consignes audio.", "طلب التعليمات الصوتية."), "declared"))
    if comfort.get("larger_text") or (prefs.get("text_scale") or 1) > 1.05:
        prefs_out.append(_stmt("pref.text", _t("Préfère un texte plus grand.", "يفضّل نصًّا أكبر."), "declared"))
    if interests:
        prefs_out.append(_stmt("pref.interests", _t("Thèmes appréciés : " + ", ".join(list(dict.fromkeys(interests))[:4]) + ".",
                                                    "مواضيع محبّبة: " + "، ".join(list(dict.fromkeys(interests))[:4]) + "."), "declared"))

    # ---- objectives & recommendations
    objectives, home, school = _objectives_and_recos(by_game, fobs, helpful, q, t_valid, t_indep, v_indep, treasure_ids)

    calibration = (session or {}).get("calibration") or {}
    return {
        "profile_kind": kind, "version": version, "generated_at": now_iso(), "session_id": (session or {}).get("id"),
        "child": {"pseudonym": child.get("pseudonym"), "age": child.get("age"), "grade": child.get("grade"),
                  "language": child.get("preferred_language", "fr")},
        "assessment": {"started_at": (session or {}).get("started_at"), "completed_at": (session or {}).get("completed_at"),
                       "language": ((session or {}).get("settings") or {}).get("content_language", child.get("preferred_language", "fr")),
                       "display_mode": (session or {}).get("display_mode"), "interaction_mode": (session or {}).get("interaction_mode"),
                       "calibration": calibration, "active_minutes": round(((session or {}).get("active_seconds") or 0) / 60)},
        "coverage": cov, "status_counts": dict(status_counts), "strengths": strengths, "difficulties": difficulties,
        "helpful_accommodations": helpful, "format_observations": fobs, "preferences": prefs_out,
        "objectives": objectives, "recommendations": {"home": home, "school": school},
        "not_assessed": not_assessed, "limitations": limitations,
        "parent_reported": {
            "priorities": [{"code": p, "text": PRIORITY_LABELS.get(p, _t(p, p))} for p in q.get("priorities") or []],
            "school_difficulties": [{"code": d, "text": DIFFICULTY_LABELS.get(d, _t(d, d))} for d in q.get("school_difficulties") or []],
            "difficulty_note": q.get("difficulty_note") or "", "autonomy": q.get("autonomy") or {},
            "subjects": ctx.get("subjects") or [], "existing_accommodations": ctx.get("existing_accommodations") or [],
        },
        "specialist": {"recommendations": ctx.get("specialist_recommendations") or "",
                       "note": _t("Recommandations existantes transmises par le parent (non vérifiées par la plateforme).",
                                  "توصيات قائمة نقلها الوليّ (لم تتحقّق منها المنصّة).")},
        "adaptation_hints": {
            "suggested_representation": suggested_rep, "evidence_strength": evidence_strength,
            "helpful_accommodation_codes": [h["code"] for h in helpful if h["source"] == "observed"],
            "declared_accommodation_codes": [h["code"] for h in helpful if h["source"] == "parent_reported"],
            "observations_count": n_valid,
        },
        "observation_index": [{"id": o["id"], "world": o["world_id"], "game": o["activity_type"], "format": o["presentation_format"],
                               "difficulty": o["difficulty"], "status": o["completion_status"], "is_correct": o.get("is_correct"),
                               "attempts": o.get("attempts", 1), "replays": o.get("instruction_replays", 0),
                               "created_at": o.get("created_at")} for o in obs],
        "ai_summary": None,
    }


def _objectives_and_recos(by_game, fobs, helpful, q, t_valid, t_indep, v_indep, treasure_ids):
    objectives, home, school = [], [], []
    codes = {h["code"] for h in helpful}
    prov = _t("Recommandation provisoire, à revoir lors des prochaines activités.", "توصية أولية، تُراجَع خلال الأنشطة القادمة.")

    def reco(target, code, text, evidence_text, ids):
        target.append({"code": code, "text": text, "evidence_text": evidence_text, "evidence_ids": ids, "limitation": prov,
                       "source": "observed" if ids else "parent_reported"})

    if t_valid and t_indep < t_valid:
        ev = _t(f"{v_indep} activité(s) illustrée(s)/manipulée(s) réussie(s) en autonomie ; {t_valid - t_indep} activité(s) écrite(s) comparable(s) ont demandé une aide.",
                f"{v_indep} نشاط مصوَّر/بالتحريك أُنجز باستقلالية؛ {t_valid - t_indep} نشاط مكتوب مماثل احتاج إلى مساعدة.")
        objectives.append({"code": "obj.math_instructions",
                           "text": _t("Accéder aux consignes mathématiques écrites avec moins d'aide.", "الوصول إلى التعليمات الرياضية المكتوبة بمساعدة أقلّ."),
                           "activity": _t("Problèmes courts accompagnés d'un dessin, puis le même type de problème en texte court.",
                                          "مسائل قصيرة مرفقة برسم، ثمّ نفس النوع من المسائل بنصّ قصير."),
                           "accommodation": _t("Consignes courtes + illustration ou objets.", "تعليمات قصيرة + رسم أو أشياء."),
                           "follow_up": _t("Noter l'aide nécessaire sur les 3 prochains devoirs de mathématiques.", "تدوين المساعدة اللازمة في الواجبات الثلاثة القادمة في الرياضيات."),
                           "parent_role": _t("Lire la consigne avec l'enfant et proposer un dessin.", "قراءة التعليمة مع الطفل واقتراح رسم."),
                           "teacher_role": _t("Valider les fiches adaptées (consigne courte + support visuel).", "اعتماد البطاقات المكيّفة (تعليمة قصيرة + سند بصري)."),
                           "review_status": "provisional", "evidence_text": ev, "evidence_ids": treasure_ids})
        if v_indep:
            reco(home, "home.visual_math", _t("Présenter les problèmes de maths avec un dessin ou des objets à compter, puis revenir progressivement au texte court.",
                                              "تقديم مسائل الرياضيات برسم أو بأشياء للعدّ، ثمّ العودة تدريجيًا إلى النص القصير."), ev, treasure_ids)
            reco(school, "school.visual_math", _t("Ajouter une illustration ou des objets concrets aux fiches de mathématiques, avec une consigne courte.",
                                                  "إضافة رسم أو أشياء ملموسة إلى بطاقات الرياضيات، مع تعليمة قصيرة."), ev, treasure_ids)
        else:
            reco(home, "home.short_math", _t("Lire la consigne de maths par petits morceaux et vérifier la compréhension avant de calculer.",
                                             "قراءة تعليمة الرياضيات على أجزاء صغيرة والتأكّد من الفهم قبل الحساب."), ev, treasure_ids)
    for game, code, ofr, oar in (("follow_path", "obj.steps", "Suivre des consignes courtes en plusieurs étapes.", "اتّباع تعليمات قصيرة من عدّة خطوات."),
                                 ("find_object", "obj.selection", "Repérer une information précise parmi d'autres avec un repère visuel.", "تحديد معلومة دقيقة من بين أخرى بالاستعانة بعلامة بصرية."),
                                 ("schoolbag", "obj.organization", "Organiser le matériel et les devoirs en étapes gérables.", "تنظيم الأدوات والواجبات في خطوات يسهل التحكّم فيها."),
                                 ("sequence_recall", "obj.sequence", "Utiliser des repères visuels pour retenir l'ordre des étapes.", "استعمال علامات بصرية لتذكّر ترتيب الخطوات.")):
        items = by_game.get(game) or []
        if items and not any(is_independent_success(o) for o in items):
            ids = [o["id"] for o in items]
            objectives.append({"code": code, "text": _t(ofr, oar),
                               "activity": _t("Activité courte du quotidien avec une liste illustrée.", "نشاط يومي قصير بقائمة مصوّرة."),
                               "accommodation": _t("Une consigne à la fois, possibilité de la réentendre.", "تعليمة واحدة في كلّ مرّة مع إمكانية إعادة سماعها."),
                               "follow_up": _t("Observer pendant deux semaines l'aide nécessaire.", "ملاحظة المساعدة اللازمة لمدّة أسبوعين."),
                               "parent_role": _t("Préparer une liste illustrée avec l'enfant.", "إعداد قائمة مصوّرة مع الطفل."),
                               "teacher_role": _t("Afficher les étapes de la tâche au tableau.", "عرض خطوات المهمّة على السبّورة."),
                               "review_status": "provisional",
                               "evidence_text": _t(f"« {GAME_LABELS[game]['fr']} » : {len(items)} activité(s) avec aide ou réponse différente.",
                                                   f"«{GAME_LABELS[game]['ar']}»: {len(items)} نشاط بمساعدة أو بإجابة مختلفة."), "evidence_ids": ids})
            if game == "schoolbag":
                reco(home, "home.bag_list", _t("Préparer le cartable avec une liste illustrée affichée près du bureau.", "تجهيز المحفظة بقائمة مصوّرة معلّقة قرب المكتب."),
                     objectives[-1]["evidence_text"], ids)
            if game in ("follow_path", "find_object"):
                reco(school, "school.one_step", _t("Donner les consignes une étape à la fois et les écrire au tableau.", "إعطاء التعليمات خطوة بخطوة وكتابتها على السبّورة."),
                     objectives[-1]["evidence_text"], ids)
    if "replay_instructions" in codes or "short_instructions" in codes:
        h = next(x for x in helpful if x["code"] in ("replay_instructions", "short_instructions"))
        reco(home, "home.repeat", _t("Proposer de réentendre la consigne, sans le présenter comme une erreur.", "اقتراح إعادة سماع التعليمة دون اعتبار ذلك خطأ."), h["evidence_text"], h["evidence_ids"])
        reco(school, "school.repeat", _t("Autoriser l'enfant à redemander la consigne ou à l'écouter à nouveau.", "السماح للطفل بطلب التعليمة من جديد أو الاستماع إليها مرّة أخرى."), h["evidence_text"], h["evidence_ids"])
    declared = [h for h in helpful if h["source"] == "parent_reported"]
    if declared:
        names_fr = ", ".join(h["text"]["fr"].lower() for h in declared[:4])
        names_ar = "، ".join(h["text"]["ar"] for h in declared[:4])
        reco(school, "school.declared", _t(f"Maintenir les aménagements déclarés : {names_fr}.", f"الحفاظ على التكييفات المصرّح بها: {names_ar}."),
             _t("Besoins déclarés par le parent.", "احتياجات صرّح بها الوليّ."), [])
    reco(home, "home.environment", _t("Prévoir un moment de travail court et calme, avec des pauses proposées par l'enfant.",
                                      "تخصيص وقت عمل قصير وهادئ، مع فترات راحة يقترحها الطفل."),
         _t("Recommandation générale d'accessibilité, non issue d'une mesure.", "توصية عامّة للإتاحة، غير ناتجة عن قياس."), [])
    reco(school, "school.participation", _t("Valoriser les réussites observées en autonomie pour soutenir la participation.",
                                            "تثمين النجاحات الملاحظة باستقلالية لدعم المشاركة."),
         _t("Recommandation générale, à adapter par l'enseignant.", "توصية عامّة يكيّفها المعلّم."), [])
    if not objectives:
        objectives.append({"code": "obj.consolidate", "text": _t("Consolider l'autonomie observée dans les activités scolaires.", "تعزيز الاستقلالية الملاحظة في الأنشطة المدرسية."),
                           "activity": _t("Poursuivre les devoirs dans le format habituel.", "مواصلة الواجبات بالصيغة المعتادة."),
                           "accommodation": _t("Aménagements déclarés maintenus.", "الإبقاء على التكييفات المصرّح بها."),
                           "follow_up": _t("Comparer avec les prochains devoirs.", "المقارنة مع الواجبات القادمة."),
                           "parent_role": _t("Encourager l'enfant à expliquer sa démarche.", "تشجيع الطفل على شرح طريقته."),
                           "teacher_role": _t("Proposer progressivement des tâches un peu plus longues.", "اقتراح مهامّ أطول قليلًا بشكل تدريجي."),
                           "review_status": "provisional", "evidence_text": _t("Peu de difficultés observées pendant la session.", "صعوبات قليلة لوحظت خلال الجلسة."), "evidence_ids": []})
    return objectives[:4], home, school


def representation_hint_observations(profile: dict) -> list[dict]:
    """ObservationSummary-compatible rows for the AI generation contract (baseline evidence)."""
    out = []
    for r in profile.get("format_observations") or []:
        if not r["comparable_activities"] or r["format"] not in FORMAT_TO_REPRESENTATION:
            continue
        out.append({"concept_id": r["concept_id"], "representation": r["representation"], "difficulty": (r["difficulties"] or [1])[0],
                    "attempts": r["comparable_activities"], "independent_successes": r["independent_successes"],
                    "assisted_successes": r["assisted_attempts"], "unsuccessful": r["unsuccessful"]})
    return out
