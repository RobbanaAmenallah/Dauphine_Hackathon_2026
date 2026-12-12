"""Server-side localization (French / Arabic).

The interface language comes from the `Accept-Language` header (sent by the web client on
every request) or an explicit `?lang=` query parameter. Texts computed on the server
(observed indicators, effort feedback, validation details, notifications, PDF labels) are
produced in that language. Errors keep a stable `code` that the client translates.

Educational CONTENT language is a separate concept (`target_language`) — see generation.
"""
from __future__ import annotations

from typing import Literal

from fastapi import Request

Lang = Literal["fr", "ar"]
SUPPORTED: tuple[str, ...] = ("fr", "ar")


def normalize_lang(value: str | None, default: Lang = "fr") -> Lang:
    if not value:
        return default
    v = value.strip().lower()
    for part in v.split(","):
        code = part.split(";")[0].strip()[:2]
        if code in SUPPORTED:
            return code  # type: ignore[return-value]
    return default


def get_lang(request: Request) -> Lang:
    """FastAPI dependency: the requester's interface language."""
    q = request.query_params.get("lang")
    if q:
        return normalize_lang(q)
    return normalize_lang(request.headers.get("accept-language"))


CATALOG: dict[str, dict[str, str]] = {
    # ------------------------------------------------------------ representations / assistance
    "rep.standard_text": {"fr": "Texte standard", "ar": "نص عادي"},
    "rep.accessible_text": {"fr": "Texte accessible", "ar": "نص ميسّر"},
    "rep.diagram": {"fr": "Schéma", "ar": "رسم توضيحي"},
    "rep.objects": {"fr": "Objets concrets", "ar": "أشياء ملموسة"},
    "rep.audio": {"fr": "Consigne audio", "ar": "تعليمة صوتية"},
    "rep.step_by_step": {"fr": "Étapes guidées", "ar": "خطوات موجّهة"},
    "rep.multimodal": {"fr": "Supports combinés", "ar": "وسائل مدمجة"},
    "assist.independent": {"fr": "En autonomie", "ar": "باستقلالية"},
    "assist.repeated_instruction": {"fr": "Consigne répétée", "ar": "مع إعادة التعليمة"},
    "assist.hint": {"fr": "Avec un indice", "ar": "مع تلميح"},
    "assist.substantial_help": {"fr": "Avec beaucoup d'aide", "ar": "مع مرافقة كبيرة"},
    "assist.not_completed": {"fr": "Non terminé", "ar": "لم يكتمل"},
    # ------------------------------------------------------------ indicators (profile_service)
    "ind.insufficient": {
        "fr": "Pas encore assez d'observations pour tirer une conclusion.",
        "ar": "لا توجد بعدُ ملاحظات كافية لاستخلاص نتيجة.",
    },
    "ind.success": {
        "fr": "{label} : {ok} exercice(s) réussi(s) sur les {n} dernier(s), dont {indep} en autonomie.",
        "ar": "{label}: نجاح في {ok} من آخر {n} تمارين، منها {indep} باستقلالية.",
    },
    "ind.assistance": {
        "fr": "{label} : aide nécessaire pour {helped} des {n} dernier(s) exercice(s).",
        "ar": "{label}: احتاج إلى المرافقة في {helped} من آخر {n} تمارين.",
    },
    "ind.best_rep": {
        "fr": "Meilleurs résultats observés avec : {rep} ({indep} réussite(s) autonome(s) sur {n}). Observation, pas une conclusion définitive.",
        "ar": "أفضل النتائج لوحظت مع: {rep} ({indep} نجاح باستقلالية من {n}). هذه ملاحظة وليست نتيجة نهائية.",
    },
    "ind.compare_insufficient": {
        "fr": "Pas encore assez d'observations pour comparer les présentations.",
        "ar": "لا توجد بعدُ ملاحظات كافية للمقارنة بين طرق العرض.",
    },
    # ------------------------------------------------------------ assessment summary
    "sum.skipped": {"fr": "{rep} : mission passée — ce choix n'est pas compté comme un échec.", "ar": "{rep}: تمّ تخطّي المهمّة — لا تُحتسب إخفاقًا."},
    "sum.unclear": {
        "fr": "{rep} : mission signalée comme peu claire — ce signalement n'est pas compté comme un échec.",
        "ar": "{rep}: أُشير إلى أنّ المهمّة غير واضحة — لا تُحتسب إخفاقًا.",
    },
    "sum.correct": {"fr": "réussie", "ar": "أُنجزت بنجاح"},
    "sum.incorrect": {"fr": "à retravailler", "ar": "تحتاج إلى مزيد من التمرّن"},
    "sum.attempts": {"fr": "{n} essais", "ar": "{n} محاولات"},
    "sum.help": {"fr": "aide demandée", "ar": "طلب المساعدة"},
    "sum.replays": {"fr": "consigne réécoutée {n} fois", "ar": "أعاد الاستماع إلى التعليمة {n} مرّات"},
    "sum.few": {"fr": "Peu d'observations : le profil reste provisoire.", "ar": "الملاحظات قليلة: يبقى الملف مؤقّتًا."},
    # ------------------------------------------------------------ child feedback (assessment)
    "fb.correct": {"fr": "Bravo ! Tu as trouvé !", "ar": "أحسنت! لقد وجدت الإجابة."},
    "fb.incorrect": {
        "fr": "Bien essayé ! Découvrons une autre façon de comprendre.",
        "ar": "محاولة جيّدة! لنجرّب طريقة أخرى للفهم.",
    },
    "fb.skipped": {"fr": "Pas de souci ! On continue à ton rythme.", "ar": "لا بأس! نواصل حسب سرعتك."},
    "fb.unclear": {"fr": "Merci de l'avoir dit. On essaie une autre mission.", "ar": "شكرًا لأنّك أخبرتنا. لنجرّب مهمّة أخرى."},
    "fb.duplicate": {"fr": "Ta réponse est bien enregistrée.", "ar": "تمّ حفظ إجابتك."},
    # ------------------------------------------------------------ boundary checks
    "chk.schema": {"fr": "Réponse conforme au contrat v1.", "ar": "الاستجابة مطابقة للعقد v1."},
    "chk.concept": {"fr": "Concept demandé : {asked}, reçu : {got}.", "ar": "المفهوم المطلوب: {asked}، المستلم: {got}."},
    "chk.answer_same": {
        "fr": "La réponse attendue est identique à la correction vérifiée par l'enseignant.",
        "ar": "الإجابة المنتظرة مطابقة للإصلاح الذي تحقّق منه المعلّم.",
    },
    "chk.answer_diff": {
        "fr": "Réponse générée « {got} » ≠ correction vérifiée « {verified} ».",
        "ar": "الإجابة المولّدة «{got}» ≠ الإصلاح المعتمد «{verified}».",
    },
    "chk.acc_ok": {"fr": "Toutes les adaptations nécessaires sont conservées.", "ar": "تمّ الحفاظ على كلّ التكييفات الضرورية."},
    "chk.acc_missing": {"fr": "Adaptations manquantes : {missing}.", "ar": "تكييفات ناقصة: {missing}."},
    "chk.language_ok": {"fr": "Contenu produit dans la langue demandée ({target}).", "ar": "المحتوى أُنتج باللغة المطلوبة ({target})."},
    "chk.language_diff": {"fr": "Langue demandée {asked}, reçue {got}.", "ar": "اللغة المطلوبة {asked}، المستلمة {got}."},
    # ------------------------------------------------------------ notifications
    "notif.homework_title": {"fr": "Nouveau devoir adapté pour {name}", "ar": "واجب منزلي مكيّف جديد لـ{name}"},
    "notif.homework_body": {"fr": "« {title} » est prêt à être consulté ou imprimé.", "ar": "«{title}» جاهز للاطّلاع أو الطباعة."},
    "notif.message_title": {"fr": "Nouveau message de {name}", "ar": "رسالة جديدة من {name}"},
    # ------------------------------------------------------------ PDF
    "pdf.kind_worksheet": {"fr": "Fiche d'activité", "ar": "بطاقة نشاط"},
    "pdf.kind_correction": {"fr": "Corrigé — réservé à l'adulte", "ar": "الإصلاح — خاصّ بالبالغ"},
    "pdf.objective": {"fr": "Objectif", "ar": "الهدف التعليمي"},
    "pdf.steps": {"fr": "Étapes", "ar": "الخطوات"},
    "pdf.my_answer": {"fr": "Ma réponse", "ar": "إجابتي"},
    "pdf.hint": {"fr": "Coup de pouce :", "ar": "تلميح:"},
    "pdf.expected": {"fr": "Réponse attendue", "ar": "الإجابة المنتظرة"},
    "pdf.explanation": {"fr": "Explication", "ar": "الشرح"},
    "pdf.why": {"fr": "Pourquoi cette adaptation ?", "ar": "لماذا تمّ اختيار هذا التكييف؟"},
    "pdf.name": {"fr": "Prénom :", "ar": "الاسم:"},
    "pdf.date": {"fr": "Date :", "ar": "التاريخ:"},
    "pdf.footer": {
        "fr": "Document pédagogique adapté — ne contient aucune information médicale",
        "ar": "وثيقة تعليمية مكيّفة — لا تحتوي على أيّ معلومات طبّية",
    },
    "pdf.page": {"fr": "Page", "ar": "صفحة"},
    "pdf.of": {"fr": "sur", "ar": "من"},
    "pdf.demo": {
        "fr": "Contenu de démonstration préparé — non généré par une IA en direct, non issu d'un manuel officiel.",
        "ar": "محتوى تجريبي مُعدّ مسبقًا — لم يُنتجه ذكاء اصطناعي مباشر وليس من كتاب مدرسي رسمي.",
    },
    "pdf.subject": {"fr": "Mathématiques", "ar": "الرياضيات"},
    "pdf.chapter": {"fr": "Fractions", "ar": "الكسور"},
    "pdf.encourage": {"fr": "Prends ton temps. Tu peux demander de l'aide à un adulte.", "ar": "خذ وقتك، يمكنك طلب المساعدة من شخص بالغ."},
    "pdf.adult_only": {
        "fr": "Ce document contient les réponses : ne pas le donner à l'enfant avant l'activité.",
        "ar": "تحتوي هذه الوثيقة على الإجابات: لا تُسلَّم للطفل قبل النشاط.",
    },
    "pdf.visual_label": {"fr": "Observe le dessin", "ar": "لاحظ الرسم"},
    "pdf.group": {"fr": "Groupe {n}", "ar": "المجموعة {n}"},
    "pdf.aria_bar": {"fr": "Barre partagée en {parts} parts égales dont {shaded} coloriées", "ar": "شريط مقسّم إلى {parts} أجزاء متساوية، منها {shaded} ملوّنة"},
    "pdf.aria_circle": {"fr": "Disque partagé en {parts} parts égales dont {shaded} coloriées", "ar": "قرص مقسّم إلى {parts} أجزاء متساوية، منها {shaded} ملوّنة"},
    "pdf.aria_objects": {"fr": "{count} objets", "ar": "{count} أشياء"},
    "pdf.aria_groups": {"fr": "{total} objets répartis en {groups} groupes égaux de {per}, {hi} groupe(s) mis en évidence", "ar": "{total} أشياء موزّعة على {groups} مجموعات متساوية من {per}، مع إبراز {hi} مجموعة"},
}


def tr(lang: str, key: str, **params) -> str:
    entry = CATALOG.get(key)
    if not entry:
        return key
    template = entry.get(lang) or entry["fr"]
    try:
        return template.format(**params)
    except (KeyError, IndexError):
        return template


def concept_label(concept: dict | None, lang: str, fallback: str = "") -> str:
    if not concept:
        return fallback
    if lang == "ar" and concept.get("label_ar"):
        return concept["label_ar"]
    return concept.get("label_fr") or fallback
