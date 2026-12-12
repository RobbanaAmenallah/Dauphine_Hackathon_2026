"""Server-side A4 printable worksheet & separate adult correction HTML/PDF generator.

- Grayscale-safe (distinct hatch patterns + borders, never color alone).
- Arabic (RTL) and French (LTR) support.
- Deterministic SVG mathematical diagrams (fraction_bar, fraction_circle, objects, object_groups).
- NEVER prints child medical information or diagnoses.
- Uses Playwright Chromium when available to render true A4 PDFs, with clean HTML preview.
"""
from __future__ import annotations

import base64
import html
import math
import re
from functools import lru_cache
from pathlib import Path
from typing import Any

from app.i18n import tr
from app.integrations.contracts import AdaptedExercise  # noqa: F401  (contract reference)


def _esc(val: Any) -> str:
    return html.escape(str(val or ""), quote=True)


def render_visual_svg(visual: dict | None, lang: str = "fr") -> str:
    """Deterministic, grayscale-safe SVG for mathematical diagrams."""
    if not visual or not isinstance(visual, dict):
        return ""
    vtype = visual.get("type")

    if vtype == "fraction_bar":
        parts = max(1, min(24, int(visual.get("parts", 4))))
        shaded = max(0, min(parts, int(visual.get("shaded", 0))))
        w, h = 480, 68
        pw = w / parts
        rects = []
        for i in range(parts):
            fill = "url(#hatch)" if i < shaded else "#FFFFFF"
            slot = (parts - 1 - i) if lang == "ar" else i  # Arabic readers start from the right
            rects.append(
                f'<rect x="{slot * pw:.1f}" y="4" width="{pw:.1f}" height="52" '
                f'fill="{fill}" stroke="#202438" stroke-width="2" />'
            )
            rects.append(
                f'<text x="{slot * pw + pw / 2:.1f}" y="36" text-anchor="middle" '
                f'font-size="13" font-family="sans-serif" fill="#202438">{i + 1}</text>'
            )
        return (
            f'<svg viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img" '
            f'aria-label="{_esc(tr(lang, "pdf.aria_bar", parts=parts, shaded=shaded))}">'
            '<defs><pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
            '<rect width="8" height="8" fill="#E8E2F4"/><line x1="0" y1="0" x2="0" y2="8" stroke="#6750A4" stroke-width="3"/>'
            "</pattern></defs>"
            + "".join(rects)
            + "</svg>"
        )

    if vtype == "fraction_circle":
        parts = max(1, min(16, int(visual.get("parts", 4))))
        shaded = max(0, min(parts, int(visual.get("shaded", 0))))
        cx, cy, r = 90, 90, 76
        paths = []
        for i in range(parts):
            a1 = (2 * math.pi * i) / parts - math.pi / 2
            a2 = (2 * math.pi * (i + 1)) / parts - math.pi / 2
            x1, y1 = cx + r * math.cos(a1), cy + r * math.sin(a1)
            x2, y2 = cx + r * math.cos(a2), cy + r * math.sin(a2)
            large = 1 if (a2 - a1) > math.pi else 0
            fill = "url(#hatchC)" if i < shaded else "#FFFFFF"
            paths.append(
                f'<path d="M{cx},{cy} L{x1:.1f},{y1:.1f} A{r},{r} 0 {large},1 {x2:.1f},{y2:.1f} Z" '
                f'fill="{fill}" stroke="#202438" stroke-width="2" />'
            )
        return (
            f'<svg viewBox="0 0 180 180" width="180" height="180" role="img" '
            f'aria-label="{_esc(tr(lang, "pdf.aria_circle", parts=parts, shaded=shaded))}">'
            '<defs><pattern id="hatchC" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
            '<rect width="8" height="8" fill="#E8E2F4"/><line x1="0" y1="0" x2="0" y2="8" stroke="#6750A4" stroke-width="3"/>'
            "</pattern></defs>"
            + "".join(paths)
            + "</svg>"
        )

    if vtype == "objects":
        count = max(1, min(40, int(visual.get("count", 6))))
        kind = visual.get("object", "apple")
        cols = min(6, count)
        rows = math.ceil(count / cols)
        w, h = cols * 54 + 16, rows * 54 + 16
        items = []
        for idx in range(count):
            c, r = idx % cols, idx // cols
            items.append(_object_glyph(kind, 35 + c * 54, 35 + r * 54))
        return (
            f'<svg viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img" '
            f'aria-label="{_esc(tr(lang, "pdf.aria_objects", count=count))}">' + "".join(items) + "</svg>"
        )

    if vtype == "object_groups":
        total = max(1, min(40, int(visual.get("total", 12))))
        groups = max(1, min(12, int(visual.get("groups", 4))))
        hi = max(0, min(groups, int(visual.get("highlight_groups", 0))))
        per = max(1, total // groups)
        kind = visual.get("object", "apple")
        gw = max(84, per * 32 + 20)
        gap = 14
        w = groups * gw + (groups - 1) * gap + 20
        h = 104
        parts = []
        for g in range(groups):
            gx = 10 + ((groups - 1 - g) if lang == "ar" else g) * (gw + gap)
            is_hi = g < hi
            stroke = "#202438"
            dash = "" if is_hi else 'stroke-dasharray="5 4"'
            fill = "#F3EFFA" if is_hi else "#FFFFFF"
            sw = "2.5" if is_hi else "1.5"
            parts.append(
                f'<rect x="{gx}" y="8" width="{gw}" height="82" rx="10" fill="{fill}" '
                f'stroke="{stroke}" stroke-width="{sw}" {dash} />'
            )
            tag = tr(lang, "pdf.group", n=g + 1) + (" ★" if is_hi else "")
            parts.append(
                f'<text x="{gx + gw / 2:.1f}" y="25" text-anchor="middle" font-size="11" '
                f'font-weight="600" font-family="sans-serif" fill="#202438">{tag}</text>'
            )
            for j in range(per):
                ox = gx + 20 + j * ((gw - 40) / max(1, per - 1)) if per > 1 else gx + gw / 2
                parts.append(_object_glyph(kind, ox, 60, scale=0.72))
        return (
            f'<svg viewBox="0 0 {w} {h}" width="{min(560, w)}" height="{h}" role="img" '
            f'aria-label="{_esc(tr(lang, "pdf.aria_groups", total=total, groups=groups, per=per, hi=hi))}">'
            + "".join(parts)
            + "</svg>"
        )

    return ""


def _object_glyph(kind: str, cx: float, cy: float, scale: float = 1.0) -> str:
    r = 15 * scale
    if kind == "star":
        pts = []
        for i in range(10):
            ang = math.pi / 2 + i * math.pi / 5
            rad = r if i % 2 == 0 else r * 0.45
            pts.append(f"{cx + rad * math.cos(ang):.1f},{cy - rad * math.sin(ang):.1f}")
        return f'<polygon points="{" ".join(pts)}" fill="#F4D58D" stroke="#202438" stroke-width="1.8"/>'
    if kind == "pencil":
        return (
            f'<rect x="{cx - r:.1f}" y="{cy - r * 0.35:.1f}" width="{r * 1.7:.1f}" height="{r * 0.7:.1f}" '
            f'rx="2" fill="#F4D58D" stroke="#202438" stroke-width="1.8"/>'
        )
    # Default: apple / round counter (clear in grayscale)
    return (
        f'<g><circle cx="{cx:.1f}" cy="{cy + 2 * scale:.1f}" r="{r * 0.85:.1f}" fill="#E6F2EC" stroke="#202438" stroke-width="2"/>'
        f'<path d="M{cx:.1f},{cy - r * 0.65:.1f} Q{cx + 5 * scale:.1f},{cy - r * 1.15:.1f} {cx + 8 * scale:.1f},{cy - r * 0.75:.1f}" '
        f'fill="none" stroke="#202438" stroke-width="1.8" stroke-linecap="round"/></g>'
    )


_FONT_DIR = Path(__file__).resolve().parent.parent / "assets" / "fonts"
_FONT_FILES = [
    ("Tajawal", "tajawal-arabic-400-normal.woff2", 400),
    ("Tajawal", "tajawal-arabic-500-normal.woff2", 500),
    ("Tajawal", "tajawal-arabic-700-normal.woff2", 700),
    ("Tajawal", "tajawal-arabic-800-normal.woff2", 800),
    ("Plus Jakarta Sans", "plus-jakarta-sans-latin-400-normal.woff2", 400),
    ("Plus Jakarta Sans", "plus-jakarta-sans-latin-700-normal.woff2", 700),
]


@lru_cache(maxsize=1)
def _embedded_fonts_css() -> str:
    """Embed the OFL fonts as data URLs so the PDF never depends on system fonts (correct Arabic shaping)."""
    rules = []
    for family, fname, weight in _FONT_FILES:
        path = _FONT_DIR / fname
        if not path.exists():
            continue
        data = base64.b64encode(path.read_bytes()).decode("ascii")
        rules.append(
            f"@font-face {{ font-family: '{family}'; font-weight: {weight}; font-style: normal; "
            f"src: url(data:font/woff2;base64,{data}) format('woff2'); }}"
        )
    return "\n".join(rules)


# Math expressions, fractions and percentages are isolated left-to-right inside Arabic text.
_MATH_RE = re.compile(r"(\d+(?:[.,]\d+)?(?:\s*[/÷×xX*+\-=:]\s*\d+(?:[.,]\d+)?)+|\d+\s*%)")


def _txt(val: Any) -> str:
    """Escape text and wrap math in <bdi dir="ltr"> so `3/4 × 12 = 9` never reverses in RTL."""
    escaped = _esc(val)
    return _MATH_RE.sub(lambda m: f'<bdi dir="ltr" class="math">{m.group(0)}</bdi>', escaped)


_OWL_SVG = (
    '<svg viewBox="0 0 64 64" width="54" height="54" aria-hidden="true">'
    '<circle cx="32" cy="34" r="28" fill="#F1EDF9"/>'
    '<path d="M32 12c-14 0-19 12-19 25s7 21 19 21 19-8 19-21-5-25-19-25z" fill="#6941C6" stroke="#243047" stroke-width="2"/>'
    '<path d="M18 20l-3-10 10 7zM46 20l3-10-10 7z" fill="#6941C6" stroke="#243047" stroke-width="2" stroke-linejoin="round"/>'
    '<path d="M32 34c-8 0-11 8-11 13 0 6 5 10 11 10s11-4 11-10c0-5-3-13-11-13z" fill="#FFF4D1"/>'
    '<circle cx="25" cy="27" r="7" fill="#fff" stroke="#243047" stroke-width="2"/><circle cx="39" cy="27" r="7" fill="#fff" stroke="#243047" stroke-width="2"/>'
    '<circle cx="25" cy="28" r="3" fill="#243047"/><circle cx="39" cy="28" r="3" fill="#243047"/>'
    '<path d="M29 33h6l-3 5z" fill="#FFD66B" stroke="#243047" stroke-width="1.5" stroke-linejoin="round"/></svg>'
)


def render_worksheet_html(
    *,
    exercise: dict,
    subject: str | None = None,
    chapter: str | None = None,
    student_ref: str | None = None,
    provenance: str | None = None,
    include_correction: bool = False,
    text_scale: float = 1.0,
) -> str:
    """Render an A4 print-optimized HTML page: student worksheet OR separate adult correction.

    The document language/direction follow the EXERCISE language (content language), not the
    interface language, so a French exercise stays French even for an Arabic-speaking parent.
    The student worksheet never contains the expected answer, correction or rationale.
    """
    lang = "ar" if exercise.get("language") == "ar" else "fr"
    direction = "rtl" if lang == "ar" else "ltr"
    font_size = max(15, min(24, int(17 * max(0.9, min(1.5, text_scale)))))
    steps = exercise.get("steps") or []
    hints = exercise.get("hints") or []
    visual_svg = render_visual_svg(exercise.get("visual"), lang=lang)
    response = exercise.get("response") or {}
    choices = response.get("choices") or []
    subject = subject or tr(lang, "pdf.subject")
    chapter = chapter or tr(lang, "pdf.chapter")

    doc_kind = tr(lang, "pdf.kind_correction" if include_correction else "pdf.kind_worksheet")
    demo_notice = f'<div class="demo-badge">{_esc(tr(lang, "pdf.demo"))}</div>' if provenance == "demo_fixture" else ""

    steps_html = ""
    if steps:
        lis = "".join(f"<li><span class=\"num\">{i + 1}</span><span>{_txt(s_)}</span></li>" for i, s_ in enumerate(steps))
        steps_html = f'<section class="box steps-box"><h2>{_esc(tr(lang, "pdf.steps"))}</h2><ol class="steps">{lis}</ol></section>'

    choices_html = ""
    if choices and not include_correction:
        items = "".join(
            f'<div class="choice"><span class="checkbox"></span><span>{_txt(c.get("label"))}</span></div>' for c in choices
        )
        choices_html = f'<div class="choices">{items}</div>'

    if include_correction:
        body_area = (
            f'<div class="adult-warning">{_esc(tr(lang, "pdf.adult_only"))}</div>'
            '<section class="box correction">'
            f"<h2>{_esc(tr(lang, 'pdf.expected'))}</h2>"
            f'<p class="answer-value"><bdi dir="ltr">{_esc(exercise.get("expected_answer"))}</bdi></p>'
            f"<h3>{_esc(tr(lang, 'pdf.explanation'))}</h3>"
            f'<p>{_txt(exercise.get("correction_explanation"))}</p>'
            f"<h3>{_esc(tr(lang, 'pdf.why'))}</h3>"
            f'<p>{_txt(exercise.get("adaptation_rationale"))}</p>'
            "</section>"
        )
    else:
        hint_html = f'<p class="hint"><strong>{_esc(tr(lang, "pdf.hint"))}</strong> {_txt(hints[0])}</p>' if hints else ""
        body_area = (
            '<section class="answer-box">'
            f"<h2>{_esc(tr(lang, 'pdf.my_answer'))}</h2>"
            + choices_html
            + '<div class="writing-lines"><div></div><div></div><div></div></div>'
            + hint_html
            + "</section>"
            + f'<p class="encourage">{_esc(tr(lang, "pdf.encourage"))}</p>'
        )

    ref_line = f"<span>{_esc(student_ref)}</span>" if student_ref else ""
    name_row = (
        ""
        if include_correction
        else f'<div class="name-row"><span>{_esc(tr(lang, "pdf.name"))} <i></i></span><span>{_esc(tr(lang, "pdf.date"))} <i></i></span></div>'
    )
    visual_block = f'<figure class="visual">{visual_svg}</figure>' if visual_svg else ""
    primary_font = "'Tajawal', 'Plus Jakarta Sans'" if lang == "ar" else "'Plus Jakarta Sans', 'Tajawal'"

    return f"""<!doctype html>
<html lang="{lang}" dir="{direction}">
<head>
<meta charset="utf-8" />
<title>{_esc(exercise.get('title', 'Fiche'))} — {_esc(doc_kind)}</title>
<style>
  {_embedded_fonts_css()}
  @page {{ size: A4; margin: 14mm 14mm 18mm; }}
  * {{ box-sizing: border-box; }}
  html, body {{ margin: 0; }}
  body {{
    font-family: {primary_font}, 'Segoe UI', Tahoma, Arial, sans-serif;
    color: #1f2937; background: #FFFFFF; padding: 18px;
    font-size: {font_size}px; line-height: {1.85 if lang == 'ar' else 1.6};
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }}
  .sheet {{ max-width: 720px; margin: 0 auto; }}
  bdi.math, .math {{ direction: ltr; unicode-bidi: isolate; font-family: 'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif; font-weight: 700; white-space: nowrap; }}
  header {{
    display: flex; align-items: center; justify-content: space-between; gap: 14px;
    border: 2px solid #243047; border-radius: 16px; padding: 12px 16px; margin-bottom: 14px;
    background: #F7F3FF;
  }}
  .head-main {{ display: flex; align-items: center; gap: 12px; min-width: 0; }}
  .meta {{ font-size: 0.78em; color: #475569; display: flex; flex-wrap: wrap; gap: 10px; }}
  .kind {{ font-size: 0.74em; font-weight: 800; border: 2px solid #243047; padding: 4px 10px; border-radius: 999px; background: #fff; white-space: nowrap; }}
  h1 {{ font-size: 1.4em; margin: 2px 0 0; line-height: 1.3; }}
  h2 {{ font-size: 1.02em; margin: 0 0 8px; }}
  h3 {{ font-size: 0.95em; margin: 14px 0 4px; }}
  .name-row {{ display: flex; gap: 24px; margin: 0 0 14px; font-size: 0.88em; }}
  .name-row span {{ flex: 1; display: flex; align-items: flex-end; gap: 8px; }}
  .name-row i {{ flex: 1; border-bottom: 1.5px dashed #64748B; height: 1.2em; }}
  .objective {{ border: 1.5px solid #CBD5E1; border-inline-start: 6px solid #6941C6; border-radius: 10px; padding: 9px 14px; margin-bottom: 14px; font-size: 0.9em; background: #FFFFFF; }}
  .instruction {{ font-size: 1.2em; font-weight: 700; margin: 16px 0; line-height: 1.7; }}
  .visual {{ margin: 14px 0; padding: 14px; border: 1.5px solid #CBD5E1; border-radius: 14px; text-align: center; page-break-inside: avoid; }}
  .visual svg {{ max-width: 100%; height: auto; }}
  .box {{ border: 1.5px solid #CBD5E1; border-radius: 14px; padding: 14px 16px; margin: 14px 0; page-break-inside: avoid; }}
  .steps {{ margin: 0; padding: 0; list-style: none; }}
  .steps li {{ display: flex; gap: 10px; align-items: flex-start; margin: 8px 0; }}
  .steps .num {{ flex: none; width: 1.7em; height: 1.7em; border-radius: 999px; border: 2px solid #243047; display: inline-flex; align-items: center; justify-content: center; font-weight: 800; font-size: 0.85em; }}
  .answer-box {{ border: 2.5px solid #243047; border-radius: 16px; padding: 16px; margin-top: 18px; page-break-inside: avoid; }}
  .writing-lines div {{ border-bottom: 1.5px dashed #64748B; height: 40px; }}
  .choices {{ display: flex; flex-wrap: wrap; gap: 14px; margin-bottom: 12px; }}
  .choice {{ display: inline-flex; align-items: center; gap: 8px; border: 2px solid #243047; border-radius: 10px; padding: 8px 14px; font-weight: 700; }}
  .checkbox {{ width: 18px; height: 18px; border: 2px solid #243047; border-radius: 4px; display: inline-block; }}
  .hint {{ font-size: 0.88em; color: #334155; margin: 12px 0 0; }}
  .encourage {{ font-size: 0.85em; color: #475569; text-align: center; margin-top: 14px; }}
  .correction {{ border: 2.5px solid #243047; background: #F8FAFC; }}
  .adult-warning {{ border: 2px dashed #B42318; color: #7f1d1d; border-radius: 10px; padding: 8px 12px; font-size: 0.85em; font-weight: 700; }}
  .answer-value {{ font-size: 1.5em; font-weight: 800; margin: 4px 0 10px; }}
  .demo-badge {{ font-size: 0.76em; border: 1px dashed #64748B; padding: 6px 10px; border-radius: 8px; margin-bottom: 12px; color: #334155; }}
  .doc-footer {{ margin-top: 22px; padding-top: 8px; border-top: 1px solid #CBD5E1; font-size: 0.74em; color: #64748B; }}
  @media print {{ body {{ padding: 0; }} .sheet {{ max-width: none; }} }}
</style>
</head>
<body>
  <main class="sheet">
    {demo_notice}
    <header>
      <div class="head-main">
        {_OWL_SVG}
        <div>
          <div class="meta"><span>{_esc(subject)}</span><span>•</span><span>{_esc(chapter)}</span>{ref_line}</div>
          <h1>{_txt(exercise.get('title', ''))}</h1>
        </div>
      </div>
      <div class="kind">{_esc(doc_kind)}</div>
    </header>
    {name_row}
    <div class="objective"><strong>{_esc(tr(lang, 'pdf.objective'))} :</strong> {_txt(exercise.get('learning_objective'))}</div>
    <p class="instruction">{_txt(exercise.get('instruction'))}</p>
    {visual_block}
    {steps_html}
    {body_area}
    <div class="doc-footer">{_esc(tr(lang, 'pdf.footer'))}</div>
  </main>
</body>
</html>"""


def html_to_pdf_bytes(html_content: str) -> bytes:
    """Render HTML to A4 PDF bytes via headless Chromium (Playwright): full HarfBuzz Arabic shaping + bidi."""
    from playwright.sync_api import sync_playwright

    is_ar = 'lang="ar"' in html_content[:400]
    page_word, of_word = ("صفحة", "من") if is_ar else ("Page", "/")
    footer = (
        f'<div style="width:100%;font-size:8px;color:#64748B;padding:0 14mm;'
        f'text-align:{"left" if is_ar else "right"};font-family:Arial,sans-serif;" dir="{"rtl" if is_ar else "ltr"}">'
        f'{page_word} <span class="pageNumber"></span> {of_word} <span class="totalPages"></span></div>'
    )
    with sync_playwright() as p:
        browser = p.chromium.launch()
        try:
            page = browser.new_page()
            page.set_content(html_content, wait_until="load")
            page.evaluate("document.fonts.ready")
            return page.pdf(
                format="A4",
                print_background=True,
                display_header_footer=True,
                header_template="<div></div>",
                footer_template=footer,
                margin={"top": "12mm", "bottom": "16mm", "left": "12mm", "right": "12mm"},
            )
        finally:
            browser.close()
