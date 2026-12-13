"""Textbook module API: upload → real pipeline job → per-learner personalisation → teacher approval → reader."""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, UploadFile

from app.api.adaptive import resolve_learner, visible_learners
from app.config import get_settings
from app.db import DB, get_db, now_iso
from app.engine import textbook as tb
from app.engine.models import LearnerProfile
from app.engine.retrieval import default_knowledge
from app.security.auth import CurrentUser, get_current_user
from app.security.authz import assert_classroom_owner, audit, not_found, require_role

router = APIRouter(prefix="/api/textbooks", tags=["textbooks"])
STEPS = ["upload", "parsing", "semantic_understanding", "chunking", "indexing", "ready_for_adaptation"]


def _job_step(db: DB, job_id: str, name: str, status: str, detail: dict | None = None, error: str | None = None):
    j = db.table("generation_jobs").select("*").eq("id", job_id).maybe_single().execute().data
    steps = [s for s in j["steps"] if s["name"] != name] + [{"name": name, "status": status, "at": now_iso(), "detail": detail or {}, "error": error}]
    steps.sort(key=lambda s: STEPS.index(s["name"]))
    done = all(any(s["name"] == n and s["status"] == "done" for s in steps) for n in STEPS)
    db.table("generation_jobs").update({"steps": steps, "status": "failed" if status == "failed" else "done" if done else "running"}).eq("id", job_id).execute()


def _book_for(db: DB, user: CurrentUser, book_id: str) -> dict:
    require_role(user, "teacher")
    b = db.table("books").select("*").eq("id", book_id).maybe_single().execute()
    if not b or not b.data or b.data["owner_id"] != user.id:
        raise not_found("Manuel")
    return b.data


def _ensure_indexed(db: DB, book: dict) -> None:
    tb.index_tree(default_knowledge(), book["tree"], book["title"])


@router.post("")
async def upload(file: UploadFile = File(...), classroom_id: str | None = Form(default=None), title: str | None = Form(default=None),
                 user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    require_role(user, "teacher")
    if classroom_id:
        assert_classroom_owner(db, user, classroom_id)
    data = await file.read()
    try:
        pages = tb.validate_upload(data, file.filename or "manuel.pdf", get_settings().max_upload_bytes)
    except tb.UploadError as e:
        raise HTTPException(422 if e.code != "file_too_large" else 413, detail={"code": e.code, "message": e.message, "recovery": "Corrigez le fichier puis relancez l'envoi."})
    digest = tb.sha256(data)
    same = [b for b in db.table("books").select("*").eq("owner_id", user.id).execute().data if b["sha256"] == digest]
    if same:  # no redundant ingestion
        return {"duplicate": True, "book": _public(same[0]), "job": db.table("generation_jobs").select("*").eq("book_id", same[0]["id"]).maybe_single().execute().data}
    prev = [b for b in db.table("books").select("*").eq("owner_id", user.id).execute().data if b["filename"] == file.filename]
    book_id = str(uuid.uuid4())
    path = f"{user.id}/{book_id}.pdf"
    db.storage.from_("textbooks").upload(path, data, {"content-type": "application/pdf"})
    book = db.table("books").insert({"id": book_id, "owner_id": user.id, "classroom_id": classroom_id, "title": title or file.filename,
                                     "filename": file.filename, "sha256": digest, "version": max([b["version"] for b in prev], default=0) + 1,
                                     "storage_path": path, "page_count": pages, "status": "processing", "created_at": now_iso()}).execute().data[0]
    job = db.table("generation_jobs").insert({"id": str(uuid.uuid4()), "book_id": book_id, "kind": "textbook_ingestion", "steps": [], "status": "running", "created_at": now_iso()}).execute().data[0]
    try:
        _job_step(db, job["id"], "upload", "done", {"bytes": len(data), "sha256": digest, "pages": pages})
        parsed = tb.parse_pdf(data)
        _job_step(db, job["id"], "parsing", "done", {"parser": parsed["parser"], "warnings": parsed["warnings"]})
        if parsed["ocr_required"]:
            raise RuntimeError("Aucune couche texte : OCR requis (non disponible). Fournissez un PDF avec texte sélectionnable.")
        tree = tb.build_tree(book_id, parsed["pages"])
        meta = tb.extract_metadata(parsed["pages"], tree)
        _job_step(db, job["id"], "semantic_understanding", "done", {"method": "heuristic"})
        n_chunks = sum(len(s["chunks"]) for c in tree["chapters"] for s in c["sections"])
        _job_step(db, job["id"], "chunking", "done", {"chapters": len(tree["chapters"]), "chunks": n_chunks})
        indexed = tb.index_tree(default_knowledge(), tree, book["title"])
        _job_step(db, job["id"], "indexing", "done", {"vectors": indexed, "embedding_model": default_knowledge().pedagogical.embedder.model_id})
        db.table("books").update({"tree": tree, "metadata": meta, "parse_info": {k: parsed[k] for k in ("parser", "warnings", "pages_without_text")}, "status": "ready"}).eq("id", book_id).execute()
        _job_step(db, job["id"], "ready_for_adaptation", "done")
    except Exception as e:  # noqa: BLE001
        db.table("books").update({"status": "failed", "error": str(e)[:200]}).eq("id", book_id).execute()
        _job_step(db, job["id"], "parsing", "failed", error=str(e)[:200])
        raise HTTPException(422, detail={"code": "ingestion_failed", "message": str(e)[:200], "recovery": "Réessayez avec un autre fichier."})
    audit(db, user.id, "textbook.uploaded", "books", book_id, {"pages": pages})
    return {"duplicate": False, "book": _public(db.table("books").select("*").eq("id", book_id).maybe_single().execute().data),
            "job": db.table("generation_jobs").select("*").eq("id", job["id"]).maybe_single().execute().data}


def _public(b: dict) -> dict:
    return {k: b.get(k) for k in ("id", "title", "filename", "version", "page_count", "status", "metadata", "parse_info", "classroom_id", "sha256", "created_at", "error")}


@router.get("")
def list_books(user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    require_role(user, "teacher")
    return {"books": [_public(b) for b in db.table("books").select("*").eq("owner_id", user.id).order("created_at").execute().data]}


@router.get("/{book_id}")
def get_book(book_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    b = _book_for(db, user, book_id)
    job = db.table("generation_jobs").select("*").eq("book_id", book_id).maybe_single().execute()
    return {"book": _public(b), "tree": b.get("tree"), "job": job.data if job else None}


@router.post("/{book_id}/adapt/{learner_id}")
def adapt_for_learner(book_id: str, learner_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    """Adapts EVERY section (not only retrieved ones) to the learner's profile; each block is validated; teacher approval required."""
    b = _book_for(db, user, book_id)
    lr = resolve_learner(db, user, learner_id)
    profile = LearnerProfile.model_validate(lr["profile"])
    _ensure_indexed(db, b)
    out = []
    for c in b["tree"]["chapters"]:
        for s in c["sections"]:
            out.append(_adapt_one(db, b, lr, profile, s))
    audit(db, user.id, "textbook.adapted", "books", book_id, {"learner": learner_id, "sections": len(out)})
    return {"contents": out}


def _adapt_one(db: DB, book: dict, lr: dict, profile: LearnerProfile, section: dict) -> dict:
    prev = [r for r in db.table("personalized_contents").select("*").eq("book_id", book["id"]).eq("learner_id", lr["id"]).eq("section_id", section["section_id"]).execute().data]
    for r in prev:
        db.table("personalized_contents").update({"is_current": False}).eq("id", r["id"]).execute()
    adapted = tb.adapt_section(section, profile)
    val = tb.validate_adapted_section(section, adapted, profile)
    return db.table("personalized_contents").insert({
        "id": str(uuid.uuid4()), "book_id": book["id"], "learner_id": lr["id"], "section_id": section["section_id"], "content": adapted,
        "validation": val, "status": "pending_teacher_approval", "version": len(prev) + 1, "is_current": True,
        "provenance": "deterministic_template", "created_at": now_iso()}).execute().data[0]


@router.post("/{book_id}/sections/{section_id}/regenerate/{learner_id}")
def regenerate_section(book_id: str, section_id: str, learner_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    b = _book_for(db, user, book_id)
    lr = resolve_learner(db, user, learner_id)
    sec = next((s for c in b["tree"]["chapters"] for s in c["sections"] if s["section_id"] == section_id), None)
    if not sec:
        raise not_found("Section")
    return _adapt_one(db, b, lr, LearnerProfile.model_validate(lr["profile"]), sec)


@router.get("/{book_id}/personalized/{learner_id}")
def compare(book_id: str, learner_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    """Teacher validation studio payload: original sections next to personalised content, with validation reports."""
    b = _book_for(db, user, book_id)
    resolve_learner(db, user, learner_id)
    cur = {r["section_id"]: r for r in db.table("personalized_contents").select("*").eq("book_id", book_id).eq("learner_id", learner_id).eq("is_current", True).execute().data}
    rows = [{"chapter": c["title"], "section_id": s["section_id"], "title": s["title"], "source_pages": s["source_pages"],
             "original": " ".join(ck["text"] for ck in s["chunks"]), "personalized": cur.get(s["section_id"])}
            for c in b["tree"]["chapters"] for s in c["sections"]]
    return {"sections": rows}


@router.post("/personalized/{content_id}/{decision}")
def decide(content_id: str, decision: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    require_role(user, "teacher")
    if decision not in ("approve", "reject"):
        raise not_found("Action")
    r = db.table("personalized_contents").select("*").eq("id", content_id).maybe_single().execute()
    if not r or not r.data:
        raise not_found("Contenu")
    _book_for(db, user, r.data["book_id"])
    status = "approved" if decision == "approve" else "rejected"
    db.table("personalized_contents").update({"status": status, "reviewed_by": user.id, "reviewed_at": now_iso()}).eq("id", content_id).execute()
    audit(db, user.id, f"textbook.{decision}", "personalized_contents", content_id, {})
    return {"id": content_id, "status": status}


def _reader_payload(db: DB, learner_id: str) -> dict:
    rows = [r for r in db.table("personalized_contents").select("*").eq("learner_id", learner_id).eq("status", "approved").eq("is_current", True).execute().data]
    books: dict[str, dict] = {}
    for r in rows:
        b = db.table("books").select("*").eq("id", r["book_id"]).maybe_single().execute().data
        e = books.setdefault(b["id"], {"book_id": b["id"], "title": b["title"], "direction": (b.get("metadata") or {}).get("direction", "ltr"), "sections": []})
        orig = next((s for c in b["tree"]["chapters"] for s in c["sections"] if s["section_id"] == r["section_id"]), None)
        e["sections"].append({"section_id": r["section_id"], "title": r["content"]["title"], "source_pages": r["content"]["source_pages"], "blocks": r["content"]["blocks"],
                              "original_text": " ".join(ck["text"] for ck in orig["chunks"]) if orig else ""})
    for e in books.values():
        e["sections"].sort(key=lambda s: s["section_id"])
    return {"books": list(books.values())}


@router.get("/reader/{learner_id}")
def reader_adult(learner_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    if user.role == "professional" or learner_id not in {l["id"] for l in visible_learners(db, user)}:
        raise not_found("Apprenant")
    return _reader_payload(db, learner_id)


child_router = APIRouter(prefix="/api/adaptive", tags=["textbooks"])


@child_router.get("/child/textbooks")
def reader_child(authorization: str | None = Header(default=None), db: DB = Depends(get_db)):
    from app.api.adaptive import _child_learner
    lr = _child_learner(db, authorization)
    return _reader_payload(db, lr["id"]) | {"display": lr["profile"]["display_preferences"]}
