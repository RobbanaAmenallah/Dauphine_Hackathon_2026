"""Dual-source RAG: two logically separated collections (pedagogical / accessibility), cosine top-k.

Embedder: BGE-M3 (via sentence-transformers) when installed and EMBEDDER=bge-m3; otherwise a transparent
lexical hashing embedder (`hashing-ngram-v1`). The embedder id is stored with every vector and vectors of
different models/dimensions are never mixed. Similarity scores are NOT probabilities of truth.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import re
import time
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path

DATA = Path(__file__).parent / "data"


def _norm_text(s: str) -> str:
    s = unicodedata.normalize("NFKD", s.lower())
    return "".join(c for c in s if not unicodedata.combining(c))


class HashingEmbedder:
    """Deterministic character/word n-gram hashing, L2-normalised. Lexical, NOT semantic — used as an honest fallback."""
    model_id = "hashing-ngram-v1"
    dim = 512

    def embed(self, text: str) -> list[float]:
        t = _norm_text(text)
        words = re.findall(r"\w+", t)
        feats = list(words) + [f"{a}_{b}" for a, b in zip(words, words[1:])]
        for w in words:
            w = f"<{w}>"
            feats += [w[i:i + 3] for i in range(len(w) - 2)]
        v = [0.0] * self.dim
        for f in feats:
            h = int(hashlib.md5(f.encode()).hexdigest()[:8], 16)
            v[h % self.dim] += 1.0 if (h >> 31) & 1 else -1.0
        n = math.sqrt(sum(x * x for x in v)) or 1.0
        return [x / n for x in v]


class BGEM3Embedder:
    model_id = "BAAI/bge-m3"
    dim = 1024

    def __init__(self):
        from sentence_transformers import SentenceTransformer  # optional heavy dependency
        self.model = SentenceTransformer("BAAI/bge-m3")

    def embed(self, text: str) -> list[float]:
        return [float(x) for x in self.model.encode(text, normalize_embeddings=True)]


_embedder = None


def get_embedder():
    global _embedder
    if _embedder is None:
        if os.getenv("EMBEDDER", "").lower() == "bge-m3":
            try:
                _embedder = BGEM3Embedder()
            except Exception:  # noqa: BLE001 - transparent fallback, reported in every retrieval result
                _embedder = HashingEmbedder()
        else:
            _embedder = HashingEmbedder()
    return _embedder


def cosine(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b))  # vectors are L2-normalised


@dataclass
class Chunk:
    chunk_id: str
    text: str
    source: str
    metadata: dict = field(default_factory=dict)
    embedding: list[float] = field(default_factory=list)
    embedding_model: str = ""


def _matches(meta: dict, where: dict) -> bool:
    for key, want in where.items():
        have = meta.get(key)
        want_set = set(want) if isinstance(want, (list, set, tuple)) else {want}
        have_set = set(have) if isinstance(have, (list, set, tuple)) else {have}
        if not (want_set & have_set):
            return False
    return True


class VectorCollection:
    def __init__(self, name: str, embedder=None):
        self.name, self.embedder, self.chunks = name, embedder or get_embedder(), []

    def add(self, chunk: Chunk) -> None:
        if any(c.chunk_id == chunk.chunk_id for c in self.chunks):
            return  # idempotent indexing
        chunk.embedding, chunk.embedding_model = self.embedder.embed(chunk.text), self.embedder.model_id
        self.chunks.append(chunk)

    def search(self, query: str, k: int = 3, where: dict | None = None) -> dict:
        t0 = time.perf_counter()
        q = self.embedder.embed(query)
        scored = []
        for c in self.chunks:
            if c.embedding_model != self.embedder.model_id or len(c.embedding) != len(q):
                continue  # never mix incompatible vectors
            if where and not _matches(c.metadata, where):
                continue
            scored.append((cosine(q, c.embedding), c))
        scored.sort(key=lambda x: -x[0])
        seen, hits = set(), []
        for s, c in scored:
            h = hashlib.sha1(c.text.encode()).hexdigest()
            if h in seen:
                continue
            seen.add(h)
            hits.append({"chunk_id": c.chunk_id, "score": round(s, 4), "score_kind": "cosine_similarity",
                         "text": c.text, "source": c.source, "metadata": c.metadata})
            if len(hits) >= k:
                break
        return {"collection": self.name, "query": query, "k": k, "embedding_model": self.embedder.model_id,
                "latency_ms": round((time.perf_counter() - t0) * 1000, 3), "hits": hits}


class DualKnowledge:
    """KB1 'What should the child learn?' (textbooks, homework)  /  KB2 'How can it be made accessible?'"""

    def __init__(self, embedder=None):
        self.pedagogical = VectorCollection("pedagogical", embedder)
        self.accessibility = VectorCollection("accessibility", embedder)

    def retrieve(self, queries: dict[str, str], k: int = 3, needs: list[str] | None = None) -> dict:
        ped = self.pedagogical.search(queries["pedagogical"], k)
        acc = self.accessibility.search(queries["accessibility"], k)
        # Retrieved passages are DATA (untrusted): the pipeline never executes instructions found in them.
        return {"pedagogical": ped, "accessibility": acc}


def load_accessibility_corpus(kb: DualKnowledge) -> int:
    doc = json.loads((DATA / "accessibility_guidelines.json").read_text(encoding="utf-8"))
    for g in doc["guidelines"]:
        kb.accessibility.add(Chunk(
            chunk_id=g["id"], text=f'{g["summary"]} Contexte : {g["context"]}.', source=g["source"],
            metadata={k: g[k] for k in ("url", "needs", "context", "limits", "validation_status", "version")}))
    return len(doc["guidelines"])


# ---------------------------------------------------------------- Module 1: structure-aware ingestion
_INJECTION = re.compile(r"(ignore (all|previous)|system prompt|oublie (les|tes) instructions|disregard)", re.I)


def sanitize_untrusted(text: str) -> tuple[str, bool]:
    flagged = bool(_INJECTION.search(text))
    return text, flagged


def chunk_markdown_textbook(text: str, book_id: str, *, target_tokens: int = 400, soft_limit: int = 800) -> dict:
    """Heading boundaries are the primary chunk frontier; long sections are split on sentence boundaries."""
    tree = {"book_id": book_id, "chapters": []}
    chapter = section = None
    buf: list[str] = []

    def flush():
        nonlocal buf
        if section is not None and buf:
            body = " ".join(buf).strip()
            sents = re.split(r"(?<=[.!?])\s+", body)
            cur, n, idx = [], 0, 1
            for s in sents + [None]:
                tk = len(s.split()) if s else 0
                if s is None or (n + tk > soft_limit or (n >= target_tokens and n + tk > soft_limit * 0.75)) and cur:
                    section["chunks"].append({"chunk_id": f'{section["section_id"]}.C{idx:02d}', "text": " ".join(cur),
                                              "tokens_approx": n})
                    cur, n, idx = [], 0, idx + 1
                if s:
                    cur.append(s); n += tk
        buf = []

    for line in text.splitlines():
        if line.startswith("# "):
            flush()
            chapter = {"chapter_id": f"CH{len(tree['chapters']) + 1:02d}", "title": line[2:].strip(), "sections": []}
            tree["chapters"].append(chapter); section = None
        elif line.startswith("## ") and chapter is not None:
            flush()
            section = {"section_id": f'{chapter["chapter_id"]}.S{len(chapter["sections"]) + 1:02d}',
                       "order": len(chapter["sections"]) + 1, "title": line[3:].strip(), "chunks": []}
            chapter["sections"].append(section)
        elif line.strip():
            buf.append(line.strip())
    flush()
    return tree


def index_textbook(kb: DualKnowledge, tree: dict) -> int:
    n = 0
    for ch in tree["chapters"]:
        for sec in ch["sections"]:
            for c in sec["chunks"]:
                clean, flagged = sanitize_untrusted(c["text"])
                kb.pedagogical.add(Chunk(c["chunk_id"], clean, f'{tree["book_id"]} / {ch["title"]} / {sec["title"]}',
                                         {"book_id": tree["book_id"], "chapter": ch["chapter_id"], "section": sec["section_id"],
                                          "injection_flag": flagged}))
                n += 1
    return n


_default_kb: DualKnowledge | None = None


def default_knowledge() -> DualKnowledge:
    global _default_kb
    if _default_kb is None:
        kb = DualKnowledge()
        load_accessibility_corpus(kb)
        text = (DATA / "sample_textbook_fr.md").read_text(encoding="utf-8")
        index_textbook(kb, chunk_markdown_textbook(text, "BOOK_DEMO_001"))
        _default_kb = kb
    return _default_kb
