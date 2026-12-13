"""Professional A4 report: « Compte rendu d'évaluation pédagogique initiale » / « تقرير التقييم التعليمي الأولي ».

- Two report types: `parent_full` and `teacher_summary` (only educationally necessary,
  parent-authorised sections; never medical or family information).
- French (LTR) and Arabic (RTL), fonts embedded (Tajawal / Plus Jakarta Sans) for correct
  Arabic shaping; mathematical expressions isolated LTR.
- Built only from the stored profile (deterministic counts); every section states its source.
- Ink-efficient: white pages, soft tinted highlights, thin rules.
"""
from __future__ import annotations

from app.services.assessment.bank import WORLD_BY_ID
from app.services.assessment.profile import FORMAT_LABELS, GAME_LABELS, STATUS_LABELS
from app.services.pdf_service import _embedded_fonts_css, _esc, _txt

R = {
    "title": ("Compte rendu d'évaluation pédagogique initiale", "تقرير التقييم التعليمي الأولي"),
    "teacher_title": ("Synthèse pédagogique pour l'enseignant", "ملخّص تعليمي للمعلّم"),
    "subtitle": ("Observations éducatives issues d'activités supervisées et d'informations transmises par le parent",
                 "ملاحظات تعليمية من أنشطة تحت إشراف الوليّ ومن معلومات قدّمها"),
    "child": ("Enfant (prénom ou pseudonyme)", "الطفل (الاسم أو الاسم المستعار)"), "age": ("Âge", "العمر"),
    "years": ("ans", "سنوات"), "grade": ("Niveau scolaire", "المستوى الدراسي"), "date": ("Date de l'évaluation", "تاريخ التقييم"),
    "lang": ("Langue de l'évaluation", "لغة التقييم"), "generated": ("Rapport généré le", "تاريخ إنشاء التقرير"),
    "version": ("Version du rapport", "نسخة التقرير"), "lang_fr": ("Français", "الفرنسية"), "lang_ar": ("Arabe", "العربية"),
    "confidential": ("Document confidentiel — destiné au parent et, avec son accord, aux professionnels de l'éducation.",
                     "وثيقة سرّية — موجّهة إلى الوليّ، وبموافقته إلى المختصّين في التربية."),
    "teacher_confidential": ("Synthèse partagée avec l'accord du parent. Ne contient aucune information médicale ou familiale.",
                             "ملخّص مُشارَك بموافقة الوليّ. لا يحتوي على أيّ معلومة طبية أو عائلية."),
    "based_on": ("Ce compte rendu repose sur des activités éducatives ludiques et sur les observations du parent.",
                 "يستند هذا التقرير إلى أنشطة تعليمية في شكل لعب وإلى ملاحظات الوليّ."),
    "s_context": ("Contexte éducatif et méthode", "السياق التعليمي والمنهجية"),
    "s_strengths": ("Points forts et capacités observées", "نقاط القوّة والقدرات الملاحظة"),
    "s_obs": ("Observations éducatives détaillées", "ملاحظات تعليمية مفصّلة"),
    "s_formats": ("Analyse des modes de présentation", "تحليل طرق العرض"),
    "s_recos": ("Recommandations personnalisées", "توصيات مخصّصة"),
    "s_plan": ("Plan d'action pédagogique initial", "خطّة العمل التعليمية الأولية"),
    "s_limits": ("Limites et révision professionnelle", "الحدود والمراجعة المهنية"),
    "s_ai": ("Synthèse rédigée par l'IA (à relire)", "ملخّص كتبه الذكاء الاصطناعي (للمراجعة)"),
    "priorities": ("Priorités du parent", "أولويات الوليّ"), "school_diff": ("Difficultés observées à l'école (selon le parent)", "صعوبات ملاحظة في المدرسة (حسب الوليّ)"),
    "accommodations": ("Aménagements existants", "التكييفات القائمة"), "specialist": ("Recommandations de spécialistes transmises", "توصيات مختصّين منقولة"),
    "interests": ("Intérêts de l'enfant", "اهتمامات الطفل"), "completed": ("Activités réalisées", "الأنشطة المنجزة"),
    "skipped": ("Activités passées ou non évaluées", "أنشطة تمّ تخطّيها أو لم تُقيَّم"), "assistance": ("Aide apportée pendant la session", "المساعدة المقدّمة خلال الجلسة"),
    "source": ("Source", "المصدر"), "src_observed": ("Observé pendant le jeu", "ملاحَظ أثناء اللعب"),
    "src_parent_reported": ("Déclaré par le parent", "صرّح به الوليّ"), "src_specialist": ("Recommandation existante de spécialiste", "توصية مختصّ قائمة"),
    "src_ai_suggestion": ("Suggestion générée par l'IA", "اقتراح مولّد بالذكاء الاصطناعي"), "src_not_assessed": ("Non évalué", "لم يُقيَّم"),
    "src_declared": ("Préférence exprimée", "تفضيل مُعبَّر عنه"),
    "none": ("Aucune information pour le moment.", "لا توجد معلومات حاليًا."),
    "domain": ("Domaine", "المجال"), "activities": ("Activités", "الأنشطة"), "results": ("Résultats observés", "النتائج الملاحظة"),
    "explored": ("Exploration", "الاستكشاف"), "fully": ("Exploré", "مُستكشَف"), "partially": ("Partiellement exploré", "مُستكشَف جزئيًا"),
    "not_explored": ("Non exploré", "غير مُستكشَف"), "independent": ("En autonomie", "باستقلالية"), "assisted": ("Avec aide", "بمساعدة"),
    "unsuccessful": ("Réponse différente", "إجابة مختلفة"), "skip_short": ("Passé / non évalué", "متخطّى / غير مُقيَّم"),
    "format": ("Présentation", "طريقة العرض"), "comparable": ("Activités comparables", "أنشطة مماثلة"), "limit": ("Limite", "الحدود"),
    "declared_vs_observed": ("Les préférences exprimées sont présentées séparément des résultats observés.", "تُعرض التفضيلات المعبَّر عنها منفصلة عن النتائج الملاحظة."),
    "preferences": ("Préférences exprimées", "التفضيلات المعبَّر عنها"), "home": ("À la maison", "في المنزل"), "school": ("À l'école", "في المدرسة"),
    "evidence": ("Observations à l'appui", "الملاحظات الداعمة"), "objective": ("Objectif éducatif", "الهدف التعليمي"),
    "activity": ("Activité suggérée", "النشاط المقترح"), "accommodation": ("Aménagement utile", "التكييف المفيد"),
    "follow_up": ("Suivi proposé", "المتابعة المقترحة"), "parent_role": ("Rôle du parent", "دور الوليّ"), "teacher_role": ("Rôle de l'enseignant", "دور المعلّم"),
    "review": ("Statut", "الحالة"), "provisional": ("Provisoire — à revoir", "أوّلي — للمراجعة"),
    "not_assessed_title": ("Informations non évaluées", "معلومات لم تُقيَّم"), "helpful": ("Aménagements utiles", "التكييفات المفيدة"),
    "difficulties": ("Difficultés éducatives observées", "الصعوبات التعليمية الملاحظة"), "chart_note": ("Nombre d'activités, non un score.", "عدد الأنشطة، وليس درجة."),
    "disclaimer": ("Ce document présente des observations pédagogiques recueillies lors d'activités supervisées et à partir des informations transmises par le parent. "
                   "Il ne constitue ni un diagnostic médical, ni une évaluation clinique standardisée, ni un bilan ergothérapique. "
                   "Les recommandations éducatives sont provisoires et peuvent être révisées avec les enseignants et les professionnels qualifiés.",
                   "يعرض هذا التقرير ملاحظات تعليمية جُمعت خلال أنشطة تحت إشراف الوليّ، وبالاستناد إلى المعلومات التي قدّمها. "
                   "ولا يُعدّ تشخيصًا طبيًا أو تقييمًا سريريًا معياريًا أو تقريرًا للعلاج الوظيفي. "
                   "وتبقى التوصيات التعليمية أولية وقابلة للمراجعة بالتعاون مع المعلّمين والمختصّين المؤهّلين."),
    "platform": ("Plateforme d'inclusion éducative", "منصّة الإدماج التربوي"),
    "ai_note": ("Texte généré automatiquement à partir des observations ci-dessus uniquement ; il ne remplace pas l'avis d'un professionnel.",
                "نص مولّد آليًا انطلاقًا من الملاحظات أعلاه فقط؛ لا يعوّض رأي المختصّ."),
    "context_line": ("Contexte scolaire", "السياق المدرسي"), "classroom": ("Recommandations pour la classe", "توصيات للقسم"),
    "representations": ("Présentations utiles observées", "طرق العرض المفيدة الملاحظة"),
    "minutes": ("min d'activité", "دقيقة نشاط"), "mode": ("Mode d'affichage", "وضع العرض"),
    "mode_adventure": ("Aventure illustrée", "مغامرة مصوّرة"), "mode_calm": ("Mode calme", "الوضع الهادئ"),
    "interaction": ("Interaction", "التفاعل"), "int_tap": ("Toucher / clic", "لمس / نقر"), "int_drag": ("Glisser-déposer", "سحب وإفلات"),
    "int_keyboard": ("Clavier", "لوحة المفاتيح"), "int_adult_assisted": ("Avec l'aide de l'adulte", "بمساعدة الراشد"),
}


_AR_ORD = {1: "الأولى", 2: "الثانية", 3: "الثالثة", 4: "الرابعة", 5: "الخامسة", 6: "السادسة", 7: "السابعة", 8: "الثامنة", 9: "التاسعة"}


def grade_label(grade: str | None, lang: str) -> str:
    """Tunisian grade names stored in French ("3e année primaire") rendered in Arabic for Arabic reports."""
    import re as _re

    g = grade or ""
    m = _re.match(r"(\d)\s*e?r?e?\s*année\s*(primaire|de base)", g)
    if lang != "ar" or not m:
        return g
    n = int(m.group(1))
    return f"السنة {_AR_ORD.get(n, n)} {'ابتدائي' if m.group(2) == 'primaire' else 'أساسي'}"


def r(key: str, lang: str) -> str:
    fr, ar = R[key]
    return ar if lang == "ar" else fr


def tx(d: dict | str | None, lang: str) -> str:
    if isinstance(d, dict):
        return d.get(lang) or d.get("fr") or ""
    return d or ""


def _src(source: str, lang: str) -> str:
    key = f"src_{source}"
    return f'<span class="src src-{_esc(source)}">{_esc(r(key, lang) if key in R else source)}</span>'


def _stmt_list(items: list[dict], lang: str, empty: bool = True) -> str:
    if not items:
        return f'<p class="muted">{_esc(r("none", lang))}</p>' if empty else ""
    lis = "".join(f'<li><span>{_txt(tx(i["text"], lang))}</span> {_src(i.get("source", "observed"), lang)}'
                  + (f'<div class="ev">{_txt(tx(i.get("evidence_text"), lang))}</div>' if i.get("evidence_text") else "") + "</li>"
                  for i in items)
    return f'<ul class="stmts">{lis}</ul>'


def _bar_chart(rows: list[tuple[str, int, int, int, int]], lang: str) -> str:
    """Horizontal stacked bars of activity COUNTS (independent / assisted / different answer / skipped)."""
    if not rows:
        return ""
    w, label_w, bar_w, row_h = 640, 250, 350, 30
    maxn = max(1, max(a + b + c + d for _, a, b, c, d in rows))
    unit = bar_w / maxn
    rtl = lang == "ar"
    colors = [("#80D4B2", "independent"), ("#FFD66B", "assisted"), ("#F5A9D0", "unsuccessful"), ("#E5E7EB", "skip_short")]
    parts = []
    for i, (label, *vals) in enumerate(rows):
        y = 8 + i * row_h
        tx_x = (w - 4) if rtl else 4
        anchor = "end" if rtl else "start"
        parts.append(f'<text x="{tx_x}" y="{y + 15}" font-size="11" text-anchor="{anchor}" fill="#243047">{_esc(label)}</text>')
        x = (w - label_w) if rtl else label_w
        for (col, _), v in zip(colors, vals):
            if not v:
                continue
            seg = v * unit
            sx = x - seg if rtl else x
            parts.append(f'<rect x="{sx:.1f}" y="{y + 2}" width="{seg:.1f}" height="18" rx="3" fill="{col}" stroke="#243047" stroke-width="0.6"/>')
            parts.append(f'<text x="{sx + seg / 2:.1f}" y="{y + 15}" font-size="10" text-anchor="middle" fill="#243047">{v}</text>')
            x = sx if rtl else x + seg
    h = 16 + len(rows) * row_h
    legend = "".join(f'<span class="lg"><i style="background:{c}"></i>{_esc(r(k, lang))}</span>' for c, k in colors)
    return (f'<figure class="chart"><svg viewBox="0 0 {w} {h}" width="100%" style="direction:ltr" role="img" aria-label="{_esc(r("chart_note", lang))}">'
            + "".join(parts) + f'</svg><figcaption>{legend}<span class="muted"> — {_esc(r("chart_note", lang))}</span></figcaption></figure>')


def _domain_rows(profile: dict, lang: str) -> str:
    rows = []
    obs_by_world: dict[str, list[dict]] = {}
    for o in profile.get("observation_index") or []:
        obs_by_world.setdefault(o["world"], []).append(o)
    for c in profile.get("coverage") or []:
        items = obs_by_world.get(c["world"], [])
        res = "<br/>".join(
            f'{_esc(tx(GAME_LABELS.get(o["game"]), lang))}'
            + (f' ({_esc(tx(FORMAT_LABELS.get(o["format"]), lang))})' if o["format"] != "game" else "")
            + f' — {_esc(tx(STATUS_LABELS.get(o["status"]), lang))}'
            + ("" if o["is_correct"] is None or o["status"] in ("skipped", "not_completed", "not_assessed") else
               (" ✓" if o["is_correct"] else (" · " + ("إجابة مختلفة" if lang == "ar" else "réponse différente"))))
            for o in items) or f'<span class="muted">{_esc(r("none", lang))}</span>'
        rows.append(f'<tr><td><strong>{_esc(tx(c["label"], lang))}</strong><div class="muted small">{_esc(tx(c["world_title"], lang))}</div></td>'
                    f'<td class="num">{c["activities"]}</td><td>{res}</td>'
                    f'<td><span class="pill pill-{c["explored"]}">{_esc(r(c["explored"], lang))}</span></td></tr>')
    return (f'<table class="tbl"><thead><tr><th>{_esc(r("domain", lang))}</th><th>{_esc(r("activities", lang))}</th>'
            f'<th>{_esc(r("results", lang))}</th><th>{_esc(r("explored", lang))}</th></tr></thead><tbody>{"".join(rows)}</tbody></table>')


def _format_table(profile: dict, lang: str) -> str:
    rows = []
    for f in profile.get("format_observations") or []:
        if f["source"] != "initial_assessment":
            continue
        rows.append(f'<tr><td>{_esc(tx(FORMAT_LABELS.get(f["format"]), lang))}</td><td class="num">{f["comparable_activities"]}</td>'
                    f'<td class="num">{f["independent_successes"]}</td><td class="num">{f["assisted_attempts"]}</td>'
                    f'<td class="num">{f["unsuccessful"]}</td><td class="num">{f["skipped"] + f["not_assessed"]}</td>'
                    f'<td class="small">{_esc(tx(f["limitation"], lang))}</td></tr>')
    if not rows:
        return f'<p class="muted">{_esc(r("none", lang))}</p>'
    return (f'<table class="tbl"><thead><tr><th>{_esc(r("format", lang))}</th><th>{_esc(r("comparable", lang))}</th>'
            f'<th>{_esc(r("independent", lang))}</th><th>{_esc(r("assisted", lang))}</th><th>{_esc(r("unsuccessful", lang))}</th>'
            f'<th>{_esc(r("skip_short", lang))}</th><th>{_esc(r("limit", lang))}</th></tr></thead><tbody>{"".join(rows)}</tbody></table>')


def _recos(items: list[dict], lang: str) -> str:
    if not items:
        return f'<p class="muted">{_esc(r("none", lang))}</p>'
    return "".join(f'<div class="reco"><p class="reco-t">{_txt(tx(i["text"], lang))}</p>'
                   f'<p class="small"><strong>{_esc(r("evidence", lang))} :</strong> {_txt(tx(i.get("evidence_text"), lang))} {_src(i.get("source", "observed"), lang)}</p>'
                   f'<p class="small muted">{_esc(tx(i.get("limitation"), lang))}</p></div>' for i in items)


def _plan(profile: dict, lang: str) -> str:
    out = []
    for i, o in enumerate(profile.get("objectives") or [], 1):
        rows = "".join(f'<tr><th>{_esc(r(k, lang))}</th><td>{_txt(tx(o.get(k), lang))}</td></tr>'
                       for k in ("activity", "accommodation", "follow_up", "parent_role", "teacher_role"))
        out.append(f'<div class="obj"><h3><span class="badge">{i}</span> {_txt(tx(o["text"], lang))}</h3><table class="kv">{rows}'
                   f'<tr><th>{_esc(r("evidence", lang))}</th><td class="small">{_txt(tx(o.get("evidence_text"), lang))}</td></tr>'
                   f'<tr><th>{_esc(r("review", lang))}</th><td><span class="pill pill-partially">{_esc(r("provisional", lang))}</span></td></tr></table></div>')
    return "".join(out) or f'<p class="muted">{_esc(r("none", lang))}</p>'


def _chips(items: list, lang: str) -> str:
    vals = [tx(i.get("text") if isinstance(i, dict) else i, lang) for i in items if i]
    if not vals:
        return f'<span class="muted">{_esc(r("none", lang))}</span>'
    return "".join(f'<span class="chip">{_esc(v)}</span>' for v in vals)


_OWL = ('<svg viewBox="0 0 120 120" width="96" height="96" aria-hidden="true"><circle cx="60" cy="64" r="52" fill="#EEE7FF"/>'
        '<path d="M60 22c-24 0-32 20-32 42s12 36 32 36 32-14 32-36-8-42-32-42z" fill="#6941C6" stroke="#243047" stroke-width="2.5"/>'
        '<path d="M34 34l-6-16 17 11zM86 34l6-16-17 11z" fill="#6941C6" stroke="#243047" stroke-width="2.5" stroke-linejoin="round"/>'
        '<path d="M30 62c-8 8-8 22 2 28 2-10 4-20-2-28zM90 62c8 8 8 22-2 28-2-10-4-20 2-28z" fill="#80D4B2" stroke="#243047" stroke-width="2"/>'
        '<path d="M60 58c-12 0-17 12-17 20 0 9 8 15 17 15s17-6 17-15c0-8-5-20-17-20z" fill="#FFF4D1"/>'
        '<circle cx="48" cy="48" r="11" fill="#fff" stroke="#243047" stroke-width="2.5"/><circle cx="72" cy="48" r="11" fill="#fff" stroke="#243047" stroke-width="2.5"/>'
        '<circle cx="49" cy="49" r="4.5" fill="#243047"/><circle cx="73" cy="49" r="4.5" fill="#243047"/>'
        '<path d="M55 58h10l-5 7z" fill="#FFD66B" stroke="#243047" stroke-width="2" stroke-linejoin="round"/>'
        '<path d="M40 92c10 6 30 6 40 0l-3 8c-10 4-24 4-34 0z" fill="#FFD66B" stroke="#243047" stroke-width="2"/></svg>')


def _cover_art() -> str:
    return ('<svg viewBox="0 0 700 150" width="100%" aria-hidden="true">'
            '<path d="M0 120 C120 70 220 140 350 100 S580 60 700 110 V150 H0z" fill="#EEE7FF"/>'
            '<path d="M0 135 C150 100 260 150 400 125 S600 105 700 130 V150 H0z" fill="#E3F6EE"/>'
            '<circle cx="610" cy="40" r="22" fill="#FFF1C7" stroke="#FFD66B" stroke-width="3"/>'
            '<g fill="none" stroke="#6941C6" stroke-width="2" stroke-linecap="round"><path d="M90 40l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z"/>'
            '<path d="M470 30l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/></g>'
            '<rect x="200" y="58" width="56" height="42" rx="6" fill="#fff" stroke="#243047" stroke-width="2"/><path d="M228 58v42" stroke="#243047" stroke-width="2"/>'
            '<rect x="300" y="70" width="40" height="30" rx="4" fill="#DDF0FC" stroke="#243047" stroke-width="2"/>'
            '<circle cx="390" cy="86" r="14" fill="#FFE2D7" stroke="#243047" stroke-width="2"/></svg>')


def render_report_html(profile: dict, *, lang: str, report_type: str = "parent_full", version_label: str = "v1",
                       generated_at: str = "", sections: list[str] | None = None) -> str:
    rtl = lang == "ar"
    teacher = report_type == "teacher_summary"
    sections = sections or ["context", "strengths", "objectives", "accommodations", "representations", "assistance", "classroom"]
    ch = profile.get("child") or {}
    ass = profile.get("assessment") or {}
    pr = profile.get("parent_reported") or {}
    title = r("teacher_title" if teacher else "title", lang)
    date = (ass.get("completed_at") or ass.get("started_at") or generated_at or "")[:10]
    lang_name = r("lang_ar" if ass.get("language") == "ar" else "lang_fr", lang)
    mode = r("mode_calm" if ass.get("display_mode") == "calm" else "mode_adventure", lang)
    inter = r(f"int_{ass.get('interaction_mode') or 'tap'}", lang) if f"int_{ass.get('interaction_mode') or 'tap'}" in R else ass.get("interaction_mode")

    meta = [("child", _esc(ch.get("pseudonym"))), ("age", f'{_esc(ch.get("age") or "—")} {_esc(r("years", lang))}'),
            ("grade", _esc(grade_label(ch.get("grade"), lang))), ("date", f'<bdi dir="ltr">{_esc(date)}</bdi>'), ("lang", _esc(lang_name)),
            ("generated", f'<bdi dir="ltr">{_esc(generated_at[:10])}</bdi>'), ("version", f'<bdi dir="ltr">{_esc(version_label)}</bdi>')]
    meta_html = "".join(f'<div class="meta-item"><span>{_esc(r(k, lang))}</span><strong>{v}</strong></div>' for k, v in meta)

    cover = f"""
<section class="cover">
  <div class="brand"><span class="dot"></span>{_esc(r("platform", lang))}</div>
  <div class="cover-head">{_OWL}<div><h1>{_esc(title)}</h1><p class="sub">{_esc(r("subtitle", lang))}</p></div></div>
  {_cover_art()}
  <div class="meta-grid">{meta_html}</div>
  <div class="note">{_esc(r("based_on", lang))}</div>
  <div class="conf">{_esc(r("teacher_confidential" if teacher else "confidential", lang))}</div>
</section>"""

    status = profile.get("status_counts") or {}
    completed = sum(v for k, v in status.items() if k.startswith("completed") or k == "answer_supplied_by_adult")
    skipped = sum(status.get(k, 0) for k in ("skipped", "not_completed", "not_assessed", "not_applicable"))
    assist_rows = "".join(f'<li>{_esc(tx(STATUS_LABELS[k], lang))} : <strong>{v}</strong></li>' for k, v in status.items() if k in STATUS_LABELS)

    blocks: list[str] = [cover]

    if not teacher:
        blocks.append(f"""
<section class="page">
  <h2><span class="n">1</span>{_esc(r("s_context", lang))}</h2>
  <div class="grid2">
    <div class="box"><h3>{_esc(r("priorities", lang))} {_src("parent_reported", lang)}</h3><div>{_chips(pr.get("priorities") or [], lang)}</div></div>
    <div class="box"><h3>{_esc(r("school_diff", lang))} {_src("parent_reported", lang)}</h3><div>{_chips(pr.get("school_difficulties") or [], lang)}</div>
      {f'<p class="small">{_esc(pr.get("difficulty_note"))}</p>' if pr.get("difficulty_note") else ""}</div>
    <div class="box"><h3>{_esc(r("accommodations", lang))} {_src("parent_reported", lang)}</h3><div>{_chips(pr.get("existing_accommodations") or [], lang)}</div></div>
    <div class="box"><h3>{_esc(r("specialist", lang))} {_src("specialist", lang)}</h3><p class="small">{_esc((profile.get("specialist") or {}).get("recommendations") or r("none", lang))}</p>
      <p class="small muted">{_esc(tx((profile.get("specialist") or {}).get("note"), lang))}</p></div>
  </div>
  <div class="box"><h3>{_esc(r("preferences", lang))} {_src("declared", lang)}</h3>{_stmt_list(profile.get("preferences") or [], lang)}</div>
  <div class="grid3">
    <div class="kpi"><strong>{completed}</strong><span>{_esc(r("completed", lang))}</span></div>
    <div class="kpi"><strong>{skipped}</strong><span>{_esc(r("skipped", lang))}</span></div>
    <div class="kpi"><strong>{ass.get("active_minutes") or 0}</strong><span>{_esc(r("minutes", lang))}</span></div>
  </div>
  <div class="box"><h3>{_esc(r("assistance", lang))} {_src("observed", lang)}</h3><ul class="plain">{assist_rows or _esc(r("none", lang))}</ul>
    <p class="small muted">{_esc(r("mode", lang))} : {_esc(mode)} · {_esc(r("interaction", lang))} : {_esc(inter)}</p></div>
</section>""")
    else:
        blocks.append(f"""
<section class="page">
  <h2><span class="n">1</span>{_esc(r("context_line", lang))}</h2>
  <div class="box"><p>{_esc(ch.get("pseudonym"))} · {_esc(grade_label(ch.get("grade"), lang))} · {_esc(lang_name)}</p>
  {('<h3>' + _esc(r("priorities", lang)) + '</h3><div>' + _chips(pr.get("priorities") or [], lang) + '</div>') if "context" in sections else ""}</div>
</section>""")

    if not teacher or "strengths" in sections:
        blocks.append(f"""
<section class="flow">
  <h2><span class="n">2</span>{_esc(r("s_strengths", lang))}</h2>
  <div class="box tint-mint">{_stmt_list(profile.get("strengths") or [], lang)}</div>
  {'' if teacher else f'<div class="box"><h3>{_esc(r("difficulties", lang))}</h3>{_stmt_list(profile.get("difficulties") or [], lang)}</div>'}
</section>""")

    if not teacher:
        chart_rows = []
        for c in profile.get("coverage") or []:
            if c["activities"]:
                chart_rows.append((tx(c["label"], lang)[:40], c["independent_successes"], max(0, c["valid"] - c["independent_successes"] - _unsucc(profile, c["world"])),
                                   _unsucc(profile, c["world"]), c["skipped"] + c["not_assessed"]))
        blocks.append(f"""
<section class="page">
  <h2><span class="n">3</span>{_esc(r("s_obs", lang))}</h2>
  {_bar_chart(chart_rows, lang)}
  {_domain_rows(profile, lang)}
  <div class="box"><h3>{_esc(r("not_assessed_title", lang))}</h3>{_stmt_list(profile.get("not_assessed") or [], lang)}</div>
</section>""")

    if not teacher or "representations" in sections:
        blocks.append(f"""
<section class="flow">
  <h2><span class="n">4</span>{_esc(r("s_formats", lang) if not teacher else r("representations", lang))}</h2>
  {_format_table(profile, lang)}
  <p class="small muted">{_esc(r("declared_vs_observed", lang))}</p>
  {('<div class="box tint-sun"><h3>' + _esc(r("helpful", lang)) + '</h3>' + _stmt_list(profile.get("helpful_accommodations") or [], lang) + '</div>') if (not teacher or "accommodations" in sections) else ''}
</section>""")

    recos = profile.get("recommendations") or {}
    if not teacher:
        blocks.append(f"""
<section class="page">
  <h2><span class="n">5</span>{_esc(r("s_recos", lang))}</h2>
  <div class="grid2"><div><h3 class="col-h">{_esc(r("home", lang))}</h3>{_recos(recos.get("home") or [], lang)}</div>
  <div><h3 class="col-h">{_esc(r("school", lang))}</h3>{_recos(recos.get("school") or [], lang)}</div></div>
</section>""")
    elif "classroom" in sections:
        blocks.append(f"""<section class="flow"><h2><span class="n">5</span>{_esc(r("classroom", lang))}</h2>{_recos(recos.get("school") or [], lang)}</section>""")

    if not teacher or "objectives" in sections:
        blocks.append(f"""
<section class="flow">
  <h2><span class="n">6</span>{_esc(r("s_plan", lang))}</h2>
  {_plan(profile, lang)}
</section>""")

    ai = profile.get("ai_summary") or {}
    if not teacher and ai.get(lang):
        blocks.append(f"""<section class="flow"><h2><span class="n">✦</span>{_esc(r("s_ai", lang))}</h2>
  <div class="box tint-lav"><p>{_txt(ai.get(lang))}</p><p class="small muted">{_src("ai_suggestion", lang)} {_esc(r("ai_note", lang))}</p></div></section>""")

    blocks.append(f"""
<section class="flow final">
  <h2><span class="n">7</span>{_esc(r("s_limits", lang))}</h2>
  {'' if teacher else _stmt_list(profile.get("limitations") or [], lang, empty=False)}
  <div class="disclaimer">{_esc(r("disclaimer", lang))}</div>
</section>""")

    primary = "'Tajawal', 'Plus Jakarta Sans'" if rtl else "'Plus Jakarta Sans', 'Tajawal'"
    return f"""<!doctype html>
<html lang="{lang}" dir="{'rtl' if rtl else 'ltr'}">
<head><meta charset="utf-8"/><title>{_esc(title)}</title>
<style>
{_embedded_fonts_css()}
@page {{ size: A4; margin: 16mm 15mm 20mm; }}
* {{ box-sizing: border-box; }}
html, body {{ margin: 0; }}
body {{ font-family: {primary}, Arial, sans-serif; color: #243047; font-size: 10.6pt; line-height: {1.75 if rtl else 1.5};
  -webkit-print-color-adjust: exact; print-color-adjust: exact; }}
bdi, .math {{ direction: ltr; unicode-bidi: isolate; font-family: 'Plus Jakarta Sans', Arial, sans-serif; }}
h1 {{ font-size: 23pt; line-height: 1.2; margin: 0 0 6px; color: #49338C; font-weight: 800; }}
h2 {{ break-after: avoid-page; font-size: 15pt; margin: 0 0 12px; color: #49338C; display: flex; align-items: center; gap: 10px; border-bottom: 2px solid #EEE7FF; padding-bottom: 6px; }}
h2 .n {{ width: 26px; height: 26px; border-radius: 8px; background: #6941C6; color: #fff; font-size: 11pt; display: inline-flex; align-items: center; justify-content: center; }}
h3 {{ font-size: 11pt; margin: 0 0 6px; break-after: avoid-page; }}
.page {{ break-before: page; }}
.flow {{ margin-top: 18px; }}
.cover {{ min-height: 245mm; display: flex; flex-direction: column; gap: 16px; }}
.brand {{ font-size: 9pt; font-weight: 700; color: #6941C6; letter-spacing: .04em; text-transform: uppercase; display: flex; gap: 8px; align-items: center; }}
.brand .dot {{ width: 10px; height: 10px; border-radius: 50%; background: #80D4B2; display: inline-block; }}
.cover-head {{ display: flex; gap: 18px; align-items: center; margin-top: 26mm; }}
.sub {{ font-size: 11pt; color: #4B5563; margin: 0; }}
.meta-grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 10px 22px; border: 1.5px solid #E5E0F5; border-radius: 14px; padding: 16px 18px; }}
.meta-item span {{ display: block; font-size: 8.5pt; color: #6B7280; }}
.meta-item strong {{ font-size: 11pt; }}
.note {{ background: #F4FBF8; border-inline-start: 5px solid #80D4B2; padding: 10px 14px; border-radius: 8px; }}
.conf {{ margin-top: auto; font-size: 9pt; color: #4B5563; border-top: 1px solid #E5E7EB; padding-top: 10px; }}
.box {{ border: 1.2px solid #E5E0F5; border-radius: 12px; padding: 12px 14px; margin: 10px 0; break-inside: avoid; }}
.tint-mint {{ background: #F4FBF8; border-color: #CDEFE1; }}
.tint-sun {{ background: #FFFBEF; border-color: #FBE7AE; }}
.tint-lav {{ background: #FAF8FF; }}
.grid2 {{ display: grid; grid-template-columns: 1fr 1fr; gap: 0 14px; }}
.grid3 {{ display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 8px 0; }}
.kpi {{ border: 1.2px solid #E5E0F5; border-radius: 12px; padding: 10px; text-align: center; }}
.kpi strong {{ display: block; font-size: 18pt; color: #6941C6; font-family: 'Plus Jakarta Sans', Arial, sans-serif; }}
.kpi span {{ font-size: 9pt; color: #4B5563; }}
.chip {{ display: inline-block; border: 1px solid #D9CFF7; background: #FAF8FF; border-radius: 999px; padding: 2px 10px; margin: 2px; font-size: 9pt; }}
.stmts {{ margin: 0; padding-inline-start: 18px; }}
.stmts li {{ margin: 5px 0; }}
.ev {{ font-size: 9pt; color: #4B5563; }}
.plain {{ margin: 0; padding-inline-start: 18px; }}
.src {{ display: inline-block; font-size: 7.5pt; font-weight: 700; border-radius: 6px; padding: 0 6px; margin-inline-start: 4px; border: 1px solid; white-space: nowrap; vertical-align: middle; }}
.src-observed {{ color: #1F6B4F; border-color: #80D4B2; background: #F4FBF8; }}
.src-parent_reported {{ color: #8A4B00; border-color: #FFB59D; background: #FFF6F2; }}
.src-specialist {{ color: #1F4E79; border-color: #7EC8F5; background: #F3FAFE; }}
.src-ai_suggestion {{ color: #49338C; border-color: #B59CF0; background: #FAF8FF; }}
.src-not_assessed, .src-declared {{ color: #374151; border-color: #D1D5DB; background: #F9FAFB; }}
.tbl {{ width: 100%; border-collapse: collapse; font-size: 9.2pt; margin: 8px 0; }}
.tbl th {{ text-align: start; background: #F6F3FF; color: #49338C; padding: 6px 8px; border-bottom: 1.5px solid #D9CFF7; }}
.tbl td {{ padding: 6px 8px; border-bottom: 1px solid #EEE; vertical-align: top; }}
.tbl tr {{ break-inside: avoid; }}
.num {{ text-align: center; font-family: 'Plus Jakarta Sans', Arial, sans-serif; font-weight: 700; }}
.pill {{ display: inline-block; border-radius: 999px; padding: 1px 8px; font-size: 8.5pt; border: 1px solid #D1D5DB; white-space: nowrap; }}
.pill-fully {{ background: #F4FBF8; border-color: #80D4B2; }}
.pill-partially {{ background: #FFFBEF; border-color: #FFD66B; }}
.pill-not_explored {{ background: #F9FAFB; }}
.small {{ font-size: 9pt; }}
.muted {{ color: #6B7280; }}
.chart {{ margin: 6px 0 12px; break-inside: avoid; }}
.chart figcaption {{ font-size: 8.5pt; display: flex; flex-wrap: wrap; gap: 10px; }}
.lg i {{ display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-inline-end: 4px; border: .6px solid #243047; vertical-align: middle; }}
.reco {{ border: 1.2px solid #E5E0F5; border-inline-start: 4px solid #6941C6; border-radius: 10px; padding: 8px 12px; margin: 8px 0; break-inside: avoid; }}
.reco-t {{ font-weight: 700; margin: 0 0 4px; }}
.reco p {{ margin: 2px 0; }}
.col-h {{ color: #49338C; }}
.obj {{ border: 1.2px solid #E5E0F5; border-radius: 12px; padding: 10px 12px; margin: 10px 0; break-inside: avoid; }}
.obj h3 {{ display: flex; gap: 8px; align-items: center; }}
.badge {{ width: 22px; height: 22px; border-radius: 50%; background: #FFD66B; display: inline-flex; align-items: center; justify-content: center; font-size: 9pt; flex: none; }}
.kv {{ width: 100%; border-collapse: collapse; font-size: 9.2pt; }}
.kv th {{ width: 30%; text-align: start; color: #6B7280; font-weight: 600; padding: 3px 6px; vertical-align: top; }}
.kv td {{ padding: 3px 6px; }}
.disclaimer {{ border: 1.5px solid #243047; border-radius: 12px; padding: 12px 14px; background: #FAFAFA; font-size: 9.8pt; break-inside: avoid; }}
</style></head>
<body>{"".join(blocks)}</body></html>"""


def _unsucc(profile: dict, world: str) -> int:
    return sum(1 for o in profile.get("observation_index") or [] if o["world"] == world and o["is_correct"] is False
               and o["status"] not in ("skipped", "not_completed", "not_assessed", "not_applicable"))


def report_pdf_bytes(html_content: str, *, lang: str, version_label: str) -> bytes:
    from playwright.sync_api import sync_playwright

    rtl = lang == "ar"
    conf = r("confidential", lang)
    page_word, of_word = ("صفحة", "من") if rtl else ("Page", "/")
    footer = (f'<div dir="{"rtl" if rtl else "ltr"}" style="width:100%;font-size:7.5px;color:#6B7280;padding:0 15mm;display:flex;'
              f'justify-content:space-between;font-family:Arial,sans-serif;"><span>{_esc(conf)} · {_esc(version_label)}</span>'
              f'<span>{page_word} <span class="pageNumber"></span> {of_word} <span class="totalPages"></span></span></div>')
    with sync_playwright() as p:
        browser = p.chromium.launch()
        try:
            page = browser.new_page()
            page.set_content(html_content, wait_until="load")
            page.evaluate("document.fonts.ready")
            return page.pdf(format="A4", print_background=True, display_header_footer=True, header_template="<div></div>",
                            footer_template=footer, margin={"top": "14mm", "bottom": "18mm", "left": "14mm", "right": "14mm"})
        finally:
            browser.close()


__all__ = ["render_report_html", "report_pdf_bytes", "WORLD_BY_ID"]
