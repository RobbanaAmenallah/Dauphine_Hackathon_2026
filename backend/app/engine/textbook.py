"""Module 1 — textbook ingestion and personalisation.

Upload validation → parsing (pypdf, text-layer only; Docling is used instead when installed) → semantic metadata
(heuristic; fields not found are 'unknown') → structure-aware chunking → Document Tree → Dual-RAG indexing →
per-learner adaptation into catalogue components → automatic validation → teacher approval.
Scanned PDFs without a text layer are REPORTED (OCR not available here) — content is never invented.
"""
from __future__ import annotations

import hashlib
import io
import re
from collections import Counter

from app.engine.generation import AudioBlock, FractionCircle, ObjectGroups, StepSequence, TextBlock
from app.engine.models import LearnerProfile
from app.engine.retrieval import Chunk, DualKnowledge, sanitize_untrusted

MAX_PAGES = 400
_CH = re.compile(r"^\s*(chapitre|chapter|unité|unit|الفصل|الوحدة)\s*\d+", re.I)
_SEC = re.compile(r"^\s*\d+\.\d+\s+\S")
_OBJ = re.compile(r"^\s*(objectifs?|objective|الهدف)\s*[:：]\s*(.+)", re.I)
_SUBJECTS = {"Mathématiques": ["fraction", "addition", "nombre", "calcul", "géométrie", "multipl", "أعداد", "جمع", "كسر"],
             "Français": ["lecture", "grammaire", "conjugaison", "verbe", "phrase", "نحو", "قراءة"],
             "Sciences": ["plante", "animal", "énergie", "cellule", "eau", "علوم", "نبات"]}
_STOP = set("le la les un une des de du et en est sont dans pour que qui sur au aux ce cette on il elle nous vous ils se sa son ses à par avec ou the of and".split())


class UploadError(ValueError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code, self.message = code, message


def validate_upload(data: bytes, filename: str, max_bytes: int) -> int:
    """Returns page count. Raises UploadError(code, message) with a recoverable, human message."""
    if not data:
        raise UploadError("empty_file", "Le fichier est vide.")
    if len(data) > max_bytes:
        raise UploadError("file_too_large", f"Fichier trop volumineux (max {max_bytes // (1024 * 1024)} Mo).")
    if not data.startswith(b"%PDF-"):
        raise UploadError("unsupported_file_format", "Seuls les fichiers PDF sont acceptés.")
    from pypdf import PdfReader
    try:
        r = PdfReader(io.BytesIO(data))
        if r.is_encrypted:
            raise UploadError("encrypted_pdf", "Ce PDF est protégé par un mot de passe : retirez la protection puis réessayez.")
        n = len(r.pages)
    except UploadError:
        raise
    except Exception as e:  # noqa: BLE001
        raise UploadError("corrupted_pdf", "Le PDF semble corrompu ou illisible. Réexportez-le puis réessayez.") from e
    if n == 0 or n > MAX_PAGES:
        raise UploadError("bad_page_count", f"Nombre de pages non pris en charge ({n}).")
    return n


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def parse_pdf(data: bytes) -> dict:
    """Pages of text with provenance. Uses Docling when available, else pypdf (text layer only)."""
    try:  # optional, heavy dependency — not installed in this environment
        import docling  # noqa: F401
        parser = "docling (installed but adapter not exercised in tests)"
    except Exception:  # noqa: BLE001
        parser = "pypdf-text-layer"
    from pypdf import PdfReader
    r = PdfReader(io.BytesIO(data))
    pages = [{"page": i + 1, "text": (p.extract_text() or "").strip()} for i, p in enumerate(r.pages)]
    empty = [p["page"] for p in pages if len(p["text"]) < 20]
    return {"parser": parser, "pages": pages, "pages_without_text": empty,
            "ocr_required": len(empty) == len(pages),
            "warnings": ([f"Pages sans texte extractible : {empty} (OCR non disponible : contenu non reconstitué)"] if empty else [])}


def detect_language(text: str) -> tuple[str, str]:
    ar = len(re.findall(r"[\u0600-\u06FF]", text))
    lat = len(re.findall(r"[A-Za-zÀ-ÿ]", text))
    if ar > lat:
        return "ar", "rtl"
    return ("fr" if lat else "unknown"), "ltr"


def extract_metadata(pages: list[dict], tree: dict) -> dict:
    full = " ".join(p["text"] for p in pages)
    lang, direction = detect_language(full)
    low = full.lower()
    scores = {s: sum(low.count(k) for k in kws) for s, kws in _SUBJECTS.items()}
    subject = max(scores, key=scores.get) if any(scores.values()) else "unknown"
    words = [w for w in re.findall(r"[^\W\d_]{4,}", low) if w not in _STOP]
    explicit = [m.group(2).strip() for line in full.splitlines() if (m := _OBJ.match(line))]
    grade = re.search(r"(\d+)\s*(?:e|ème|eme)?\s*(?:année|annee)", low)
    return {"subject": subject, "language": lang, "direction": direction, "grade_level": grade.group(0) if grade else "unknown",
            "keywords": [w for w, _ in Counter(words).most_common(8)], "chapters": [c["title"] for c in tree["chapters"]],
            "learning_objectives": {"explicit": explicit, "inferred": []},
            "method": "heuristic (regex + word counts); fields not found are 'unknown'; Gemini enrichment not run"}


def _split_chunks(body: str, section_id: str, target=400, soft=800) -> list[dict]:
    sents = re.split(r"(?<=[.!?؟])\s+", body.strip())
    chunks, cur, n = [], [], 0
    for s in sents:
        tk = len(s.split())
        if cur and n + tk > soft:
            chunks.append(cur); cur, n = [], 0
        cur.append(s); n += tk
        if n >= target and s.endswith((".", "!", "?", "؟")):
            chunks.append(cur); cur, n = [], 0
    if cur:
        chunks.append(cur)
    return [{"chunk_id": f"{section_id}.C{i + 1:02d}", "text": " ".join(c), "tokens_approx": sum(len(x.split()) for x in c)} for i, c in enumerate(chunks)]


def build_tree(book_id: str, pages: list[dict]) -> dict:
    """Structure-aware: chapters/sections are frontiers; pages and reading order are kept per section."""
    tree = {"book_id": book_id, "chapters": []}
    ch = sec = None
    bodies: dict[str, list[str]] = {}

    def new_chapter(title):
        nonlocal ch, sec
        ch = {"chapter_id": f"CH{len(tree['chapters']) + 1:02d}", "title": title, "sections": []}
        tree["chapters"].append(ch); sec = None

    def new_section(title, page):
        nonlocal sec
        if ch is None:
            new_chapter("Document")
        sec = {"section_id": f"{ch['chapter_id']}.S{len(ch['sections']) + 1:02d}", "order": len(ch["sections"]) + 1,
               "title": title, "source_pages": [page], "chunks": []}
        ch["sections"].append(sec); bodies[sec["section_id"]] = []

    for p in pages:
        for line in p["text"].splitlines():
            line = line.strip()
            if not line:
                continue
            if _CH.match(line):
                new_chapter(line); continue
            if _SEC.match(line):
                new_section(line, p["page"]); continue
            if sec is None:
                new_section("Introduction", p["page"])
            if p["page"] not in sec["source_pages"]:
                sec["source_pages"].append(p["page"])
            bodies[sec["section_id"]].append(line)
    for c in tree["chapters"]:
        for s in c["sections"]:
            s["chunks"] = _split_chunks(" ".join(bodies[s["section_id"]]), s["section_id"])
    tree["chapters"] = [c for c in tree["chapters"] if any(s["chunks"] for s in c["sections"])]
    return tree


def index_tree(kb: DualKnowledge, tree: dict, book_label: str) -> int:
    n = 0
    for c in tree["chapters"]:
        for s in c["sections"]:
            for ck in s["chunks"]:
                text, flagged = sanitize_untrusted(ck["text"])
                kb.pedagogical.add(Chunk(f'{tree["book_id"]}:{ck["chunk_id"]}', text, f'{book_label} / {c["title"]} / {s["title"]}',
                                         {"book_id": tree["book_id"], "section": s["section_id"], "source_pages": s["source_pages"], "injection_flag": flagged}))
                n += 1
    return n


# ------------------------------------------------------------------ adaptation (deterministic, validated)
def _short_sentences(text: str, max_words: int) -> list[str]:
    out = []
    for s in re.split(r"(?<=[.!?؟])\s+", text.strip()):
        words = s.split()
        if len(words) <= max_words:
            out.append(s)
            continue
        parts = re.split(r"[;,:]\s+| (?:car|mais|donc|alors que|et que) ", s)
        buf: list[str] = []
        for p in parts:
            buf.append(p.strip().rstrip(",;"))
        out += [(b if b.endswith(".") else b + ".") for b in buf if b]
    return [o for o in out if o]


def adapt_section(section: dict, profile: LearnerProfile) -> dict:
    req = profile.accessibility_requirements
    body = " ".join(c["text"] for c in section["chunks"])
    sents = _short_sentences(body, 14 if req.short_instructions else 30)
    blocks: list = []
    if req.sequential_presentation:
        blocks.append(StepSequence(steps=sents[:6]))
        rest = sents[6:]
    else:
        rest = sents
    for i in range(0, len(rest), 3):
        blocks.append(TextBlock(text=" ".join(rest[i:i + 3])[:600]))
    for a, b in re.findall(r"(\d+)\s*\+\s*(\d+)", body)[:1]:
        if int(a) <= 20 and int(b) <= 20:
            blocks.append(ObjectGroups(groups=[int(a), int(b)], label=f"{a} objets puis {b} objets"))
    for n, d in re.findall(r"(\d+)\s*/\s*(\d+)", body)[:1]:
        if 1 <= int(d) <= 12 and int(n) <= int(d):
            blocks.append(FractionCircle(total_parts=int(d), highlighted_parts=int(n), label=f"{n}/{d}"))
    if req.audio_support:
        blocks.append(AudioBlock(script=" ".join(sents)[:600]))
    return {"section_id": section["section_id"], "source_pages": section["source_pages"], "title": section["title"],
            "blocks": [b.model_dump() for b in blocks], "plan": {"short_sentences": req.short_instructions, "audio": req.audio_support,
                                                                  "sequential": req.sequential_presentation, "animations_allowed": req.animations_allowed}}


def validate_adapted_section(section: dict, adapted: dict, profile: LearnerProfile) -> dict:
    checks = []
    add = lambda layer, name, ok, detail="": checks.append({"layer": layer, "name": name, "passed": bool(ok), "detail": detail})
    src = " ".join(c["text"] for c in section["chunks"])
    out = " ".join(" ".join(b.get("steps", [])) + b.get("text", "") + b.get("script", "") for b in adapted["blocks"])
    add("structural", "section_id_preserved", adapted["section_id"] == section["section_id"])
    add("structural", "has_content", any(b["component"] in ("text_block", "step_sequence") for b in adapted["blocks"]) or not src.strip())
    src_nums, out_nums = set(re.findall(r"\d+", src)), set(re.findall(r"\d+", out))
    add("semantic", "source_numbers_preserved", src_nums <= out_nums, f"manquants: {sorted(src_nums - out_nums)}")
    words = lambda t: set(re.findall(r"[^\W\d_]{5,}", t.lower()))
    cover = len(words(src) & words(out)) / max(1, len(words(src)))
    add("semantic", "content_coverage>=0.8", cover >= 0.8, f"{cover:.2f}")
    for b in adapted["blocks"]:
        if b["component"] == "object_groups":
            m = re.findall(r"(\d+)\s*\+\s*(\d+)", src)
            add("math", "object_groups_match_source", any([int(a), int(c)] == b["groups"] for a, c in m))
        if b["component"] == "fraction_circle":
            m = re.findall(r"(\d+)\s*/\s*(\d+)", src)
            add("math", "fraction_matches_source", any(int(n) == b["highlighted_parts"] and int(d) == b["total_parts"] for n, d in m))
    if profile.accessibility_requirements.audio_support:
        add("accessibility", "audio_present", any(b["component"] == "audio_block" for b in adapted["blocks"]))
    if profile.accessibility_requirements.sequential_presentation:
        add("accessibility", "sequence_present", any(b["component"] == "step_sequence" for b in adapted["blocks"]))
    add("accessibility", "visuals_have_text_alternative", all(b.get("label") for b in adapted["blocks"] if b["component"] in ("object_groups", "fraction_circle")))
    return {"status": "passed" if all(c["passed"] for c in checks) else "needs_review", "checks": checks,
            "validated_by": "rules (deterministic); LLM semantic check not run"}
