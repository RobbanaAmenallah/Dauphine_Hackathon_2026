"""Assignments (7-step teacher workflow), personalized variants, resource library, and PDFs."""
from __future__ import annotations

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from pydantic import BaseModel, Field

from app.config import get_settings
from app.i18n import tr
from app.db import DB, get_db, now_iso
from app.integrations.ai_client import AIService, AIServiceError, get_ai_service
from app.integrations.contracts import AdaptedExercise, GenerationRequest, Representation, child_view
from app.security.auth import CurrentUser, get_current_user
from app.security.authz import (
    assert_assignment_owner,
    assert_child_access,
    assert_classroom_owner,
    assert_variant_access,
    audit,
    is_teacher_of,
    not_found,
    require_role,
)
from app.services.generation_service import (
    cache_key,
    child_context,
    create_variant_row,
    item_payload,
    observation_summaries,
    run_generation,
)
from app.services.pdf_service import html_to_pdf_bytes, render_worksheet_html

router = APIRouter(prefix="/api", tags=["assignments, variants & resources"])

ALLOWED_MIMES = {"application/pdf", "image/png", "image/jpeg", "image/webp"}


class VerifyItemBody(BaseModel):
    id: str | None = None
    question: str = Field(min_length=1, max_length=1200)
    instructions: str | None = None
    numbers: list[float] = Field(default_factory=list)
    expected_answer: str = Field(min_length=1, max_length=120)
    correction_explanation: str | None = None
    concept_id: str | None = None
    learning_objective: str = Field(min_length=3, max_length=400)
    difficulty: int = Field(default=2, ge=1, le=5)
    source_page: int | None = None


class VerifyAssignmentBody(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    items: list[VerifyItemBody] = Field(min_length=1, max_length=30)


ContentLang = Literal["fr", "ar"]


class GenerateVariantsBody(BaseModel):
    child_ids: list[str] = Field(min_length=1, max_length=50)
    representation_overrides: dict[str, Representation] = Field(default_factory=dict)
    # Language of the generated educational material. None = each child's preferred language.
    # Kept separate from the interface language (a parent may read the UI in Arabic and print in French).
    target_language: ContentLang | None = None


class RegenerateVariantBody(BaseModel):
    target_representation: Representation | None = None
    target_language: ContentLang | None = None


class EditVariantBody(BaseModel):
    title: str | None = None
    instruction: str | None = None
    steps: list[str] | None = None
    hints: list[str] | None = None
    audio_script: str | None = None
    adaptation_rationale: str | None = None


class ResourceAdaptBody(BaseModel):
    child_id: str
    target_representation: Representation | None = None
    target_language: ContentLang | None = None


def _validate_upload(file: UploadFile | None) -> tuple[bytes | None, str | None]:
    if not file:
        return None, None
    mime = (file.content_type or "").lower()
    if mime not in ALLOWED_MIMES:
        raise HTTPException(
            status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail={"code": "unsupported_file_format", "message": "Format non pris en charge. Utilisez un PDF, PNG, JPEG ou WEBP."},
        )
    data = file.file.read()
    if len(data) > get_settings().max_upload_bytes:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail={"code": "file_too_large", "message": "Fichier trop volumineux (max 10 Mo)."})
    return data, mime


# ------------------------------------------------------------------ Assignments

@router.get("/assignments")
def list_assignments(classroom_id: str | None = None, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    if user.role == "teacher":
        q = db.table("assignments").select("*").eq("teacher_id", user.id).order("created_at", desc=True)
        if classroom_id:
            assert_classroom_owner(db, user, classroom_id)
            q = q.eq("classroom_id", classroom_id)
        rows = q.execute().data
        out = []
        for a in rows:
            vs = db.table("adapted_variants").select("id,child_id,status,representation,provenance").eq("assignment_id", a["id"]).eq("is_current", True).execute().data
            out.append({**a, "variants": vs})
        return out

    # Parent: only published assignments/variants for their own children
    children = db.table("children").select("id,pseudonym,avatar").eq("parent_id", user.id).execute().data
    c_by_id = {c["id"]: c for c in children}
    if not c_by_id:
        return []
    variants = db.table("adapted_variants").select("*").in_("child_id", list(c_by_id.keys())).order("created_at", desc=True).execute().data
    visible = [v for v in variants if v["status"] == "published" or (v.get("assignment_id") is None and v["status"] in ("ready", "approved"))]
    a_ids = list({v["assignment_id"] for v in visible if v.get("assignment_id")})
    a_map = {}
    if a_ids:
        for a in db.table("assignments").select("id,title,subject,due_date,published_at").in_("id", a_ids).execute().data:
            a_map[a["id"]] = a
    out = []
    for v in visible:
        a = a_map.get(v.get("assignment_id") or "")
        attempts = db.table("exercise_attempts").select("id,is_correct,assistance,created_at").eq("variant_id", v["id"]).order("created_at", desc=True).execute().data
        out.append({
            "variant_id": v["id"],
            "assignment_id": v.get("assignment_id"),
            "title": (a["title"] if a else None) or v.get("title") or "Activité adaptée",
            "subject": a["subject"] if a else "Mathématiques",
            "due_date": a.get("due_date") if a else None,
            "child": c_by_id[v["child_id"]],
            "representation": v.get("representation"),
            "generation_mode": v.get("generation_mode"),
            "status": v["status"],
            "provenance": v.get("provenance"),
            "learning_objective": (v.get("content") or {}).get("learning_objective"),
            "completed": len(attempts) > 0,
            "last_attempt": attempts[0] if attempts else None,
            "created_at": v.get("published_at") or v.get("created_at"),
        })
    return out


@router.post("/assignments", status_code=status.HTTP_201_CREATED)
def create_assignment(
    classroom_id: str = Form(...),
    title: str = Form(default="Nouveau devoir"),
    subject: str = Form(default="Mathématiques"),
    due_date: str | None = Form(default=None),
    manual_text: str | None = Form(default=None),
    manual_correction: str | None = Form(default=None),
    source_file: UploadFile | None = File(default=None),
    correction_file: UploadFile | None = File(default=None),
    user: CurrentUser = Depends(get_current_user),
    db: DB = Depends(get_db),
):
    assert_classroom_owner(db, user, classroom_id)
    src_bytes, src_mime = _validate_upload(source_file)
    corr_bytes, corr_mime = _validate_upload(correction_file)

    if not src_bytes and not (manual_text and manual_text.strip()):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail={"code": "missing_source", "message": "Ajoutez un fichier ou saisissez l'énoncé."})

    aid = str(uuid.uuid4())
    src_path = corr_path = None
    if src_bytes:
        src_path = f"{user.id}/{aid}/source"
        db.storage.from_("assignment-sources").upload(src_path, src_bytes, {"content-type": src_mime})
    if corr_bytes:
        corr_path = f"{user.id}/{aid}/correction"
        db.storage.from_("assignment-sources").upload(corr_path, corr_bytes, {"content-type": corr_mime})

    row = db.table("assignments").insert({
        "id": aid,
        "classroom_id": classroom_id,
        "teacher_id": user.id,
        "title": title.strip() or "Nouveau devoir",
        "subject": subject,
        "status": "draft",
        "source_file_path": src_path,
        "source_mime": src_mime,
        "correction_file_path": corr_path,
        "correction_mime": corr_mime,
        "manual_text": manual_text,
        "manual_correction": manual_correction,
        "due_date": due_date or None,
    }).execute().data[0]
    audit(db, user.id, "assignment.created", "assignments", aid)
    return row


@router.post("/assignments/{assignment_id}/extract")
def extract_assignment(
    assignment_id: str,
    user: CurrentUser = Depends(get_current_user),
    db: DB = Depends(get_db),
    ai: AIService = Depends(get_ai_service),
):
    a = assert_assignment_owner(db, user, assignment_id)
    db.table("assignments").update({"status": "extracting", "extraction_error": None}).eq("id", assignment_id).execute()

    src_bytes = db.storage.from_("assignment-sources").download(a["source_file_path"]) if a.get("source_file_path") else None
    corr_bytes = db.storage.from_("assignment-sources").download(a["correction_file_path"]) if a.get("correction_file_path") else None

    try:
        res = ai.extract_assignment(
            source=src_bytes,
            source_mime=a.get("source_mime"),
            correction=corr_bytes,
            correction_mime=a.get("correction_mime"),
            manual_text=a.get("manual_text"),
            manual_correction=a.get("manual_correction"),
            title_hint=a.get("title"),
        )
    except AIServiceError as e:
        db.table("assignments").update({"status": "extraction_failed", "extraction_error": f"{e.code}: {e.message}"}).eq("id", assignment_id).execute()
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY,
            detail={"code": e.code, "message": e.message, "manual_fallback": True},
        ) from e

    # Replace draft items
    db.table("assignment_items").delete().eq("assignment_id", assignment_id).execute()
    created_items = []
    for idx, it in enumerate(res.items):
        created_items.append(
            db.table("assignment_items").insert({
                "assignment_id": assignment_id,
                "position": idx,
                "question": it.question,
                "instructions": it.instructions,
                "numbers": it.numbers,
                "expected_answer": it.expected_answer,
                "correction_explanation": it.correction_explanation,
                "concept_id": it.concept_id,
                "learning_objective": it.learning_objective,
                "difficulty": it.difficulty,
                "source_page": it.source_page,
                "uncertain_fields": it.uncertain_fields,
                "locked": False,
            }).execute().data[0]
        )

    updated = db.table("assignments").update({
        "title": res.title,
        "status": "requires_review",
        "extraction": res.model_dump(mode="json"),
        "extraction_provenance": res.provenance,
        "extraction_error": None,
    }).eq("id", assignment_id).execute().data[0]

    return {"assignment": updated, "items": created_items, "warnings": res.warnings, "provenance": res.provenance}


@router.post("/assignments/{assignment_id}/verify")
def verify_assignment(assignment_id: str, body: VerifyAssignmentBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    a = assert_assignment_owner(db, user, assignment_id)
    if a["status"] == "published":
        raise HTTPException(status.HTTP_409_CONFLICT, detail={"code": "already_published", "message": "Un devoir publié est verrouillé."})

    db.table("assignment_items").delete().eq("assignment_id", assignment_id).execute()
    items = []
    for idx, it in enumerate(body.items):
        items.append(
            db.table("assignment_items").insert({
                "assignment_id": assignment_id,
                "position": idx,
                **it.model_dump(exclude={"id"}),
                "uncertain_fields": [],
                "locked": False,
            }).execute().data[0]
        )
    updated = db.table("assignments").update({
        "title": body.title,
        "status": "verified",
        "verified_at": now_iso(),
    }).eq("id", assignment_id).execute().data[0]
    audit(db, user.id, "assignment.verified", "assignments", assignment_id)
    return {"assignment": updated, "items": items}


@router.get("/assignments/{assignment_id}")
def get_assignment(assignment_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    a = assert_assignment_owner(db, user, assignment_id)
    items = db.table("assignment_items").select("*").eq("assignment_id", assignment_id).order("position").execute().data
    variants = db.table("adapted_variants").select("*").eq("assignment_id", assignment_id).eq("is_current", True).execute().data
    # Attach student pseudonyms and accommodations (never medical info)
    cids = list({v["child_id"] for v in variants})
    children_map = {}
    if cids:
        for c in db.table("children").select("id,pseudonym,avatar,preferred_language").in_("id", cids).execute().data:
            a11y = db.table("accessibility_preferences").select("required_accommodations").eq("child_id", c["id"]).maybe_single().execute()
            children_map[c["id"]] = {**c, "accommodations": ((a11y.data or {}).get("required_accommodations") if a11y else []) or []}
    signed_source = None
    if a.get("source_file_path"):
        try:
            signed_source = db.storage.from_("assignment-sources").create_signed_url(a["source_file_path"], 300).get("signedURL")
        except Exception:  # noqa: BLE001
            signed_source = None
    return {
        "assignment": a,
        "items": items,
        "variants": [{**v, "child": children_map.get(v["child_id"])} for v in variants],
        "source_preview_url": signed_source,
    }


@router.post("/assignments/{assignment_id}/generate")
def generate_variants(
    assignment_id: str,
    body: GenerateVariantsBody,
    user: CurrentUser = Depends(get_current_user),
    db: DB = Depends(get_db),
    ai: AIService = Depends(get_ai_service),
):
    a = assert_assignment_owner(db, user, assignment_id)
    if a["status"] not in ("verified", "in_review", "generating"):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail={"code": "not_verified", "message": "Vérifiez et confirmez d'abord l'extraction avant de générer les versions adaptées."},
        )
    items = db.table("assignment_items").select("*").eq("assignment_id", assignment_id).order("position").execute().data
    if not items:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail={"code": "no_items", "message": "Aucun exercice vérifié."})
    primary_item = items[0]

    db.table("assignments").update({"status": "generating"}).eq("id", assignment_id).execute()
    res_rows = (
        db.table("curriculum_resources").select("id").eq("concept_id", primary_item.get("concept_id") or "fraction_of_quantity").execute().data
    )
    resource_ids = [r["id"] for r in res_rows[:2]]

    results = []
    for cid in body.child_ids:
        if not is_teacher_of(db, user, cid):
            raise HTTPException(status.HTTP_403_FORBIDDEN, detail={"code": "student_not_in_class", "message": "Un élève sélectionné n'appartient pas à votre classe."})
        child = db.table("children").select("*").eq("id", cid).maybe_single().execute().data
        target_rep = body.representation_overrides.get(cid)
        content_lang = body.target_language or child.get("preferred_language", "fr")
        # Language is part of the cache key: an Arabic request never reuses a French variant.
        key = cache_key(assignment_id, a.get("version", 1), primary_item["id"], cid, child.get("profile_version", 1), target_rep, content_lang)

        # Reuse cached validated variant if inputs haven't changed
        existing = db.table("adapted_variants").select("*").eq("assignment_id", assignment_id).eq("child_id", cid).eq("is_current", True).maybe_single().execute()
        if existing and existing.data and existing.data.get("cache_key") == key and existing.data["status"] in ("ready", "approved", "published"):
            results.append(existing.data)
            continue

        version = 1
        if existing and existing.data:
            version = int(existing.data.get("version", 1)) + 1
            db.table("adapted_variants").update({"is_current": False}).eq("id", existing.data["id"]).execute()

        vrow = create_variant_row(db, child=child, assignment=a, item=primary_item, mode="adaptation", key=key, version=version)
        req = GenerationRequest(
            generation_mode="adaptation",
            original_item=item_payload(primary_item),
            learning_objective=primary_item.get("learning_objective") or "Objectif pédagogique du devoir",
            concept_id=primary_item.get("concept_id") or "fraction_of_quantity",
            verified_correction=primary_item.get("correction_explanation") or primary_item.get("expected_answer"),
            target_representation=target_rep,
            target_difficulty=primary_item.get("difficulty", 2),
            child=child_context(db, child),
            observations=observation_summaries(db, cid),
            resource_ids=resource_ids,
            output_language=content_lang,
        )
        results.append(run_generation(db, ai, vrow, req, verified_answer=primary_item.get("expected_answer")))

    db.table("assignments").update({"status": "in_review"}).eq("id", assignment_id).execute()
    audit(db, user.id, "variants.generated", "assignments", assignment_id, {"count": len(results)})
    return {"assignment_id": assignment_id, "variants": results}


# ------------------------------------------------------------------ Variants

@router.get("/variants/{variant_id}")
def get_variant(variant_id: str, view: str = "adult", user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    v = assert_variant_access(db, user, variant_id)
    child = db.table("children").select("id,pseudonym,avatar,grade,preferred_language").eq("id", v["child_id"]).maybe_single().execute().data
    a11y = db.table("accessibility_preferences").select("*").eq("child_id", v["child_id"]).maybe_single().execute()
    content = v.get("content") or {}
    if view == "child":
        return {
            "id": v["id"],
            "child": child,
            "accessibility": (a11y.data if a11y else None) or {},
            "exercise": child_view(content),
            "provenance": v.get("provenance"),
        }
    return {**v, "child": child, "accessibility": (a11y.data if a11y else None) or {}}


@router.post("/variants/{variant_id}/regenerate")
def regenerate_variant(
    variant_id: str,
    body: RegenerateVariantBody,
    user: CurrentUser = Depends(get_current_user),
    db: DB = Depends(get_db),
    ai: AIService = Depends(get_ai_service),
):
    v = assert_variant_access(db, user, variant_id, teacher_write=True)
    if v["status"] == "published":
        raise HTTPException(status.HTTP_409_CONFLICT, detail={"code": "already_published", "message": "Version déjà publiée."})
    a = db.table("assignments").select("*").eq("id", v["assignment_id"]).maybe_single().execute().data
    item = db.table("assignment_items").select("*").eq("id", v["assignment_item_id"]).maybe_single().execute().data
    child = db.table("children").select("*").eq("id", v["child_id"]).maybe_single().execute().data

    db.table("adapted_variants").update({"is_current": False}).eq("id", v["id"]).execute()
    new_version = int(v.get("version", 1)) + 1
    content_lang = body.target_language or (v.get("content") or {}).get("language") or child.get("preferred_language", "fr")
    key = cache_key(a["id"], item["id"], child["id"], child.get("profile_version", 1), body.target_representation, new_version, content_lang)
    vrow = create_variant_row(db, child=child, assignment=a, item=item, mode=v.get("generation_mode", "adaptation"), key=key, version=new_version)
    req = GenerationRequest(
        generation_mode=v.get("generation_mode", "adaptation"),
        original_item=item_payload(item),
        learning_objective=item.get("learning_objective") or "Objectif pédagogique",
        concept_id=item.get("concept_id") or "fraction_of_quantity",
        verified_correction=item.get("correction_explanation") or item.get("expected_answer"),
        target_representation=body.target_representation,
        target_difficulty=item.get("difficulty", 2),
        child=child_context(db, child),
        observations=observation_summaries(db, child["id"]),
        output_language=content_lang,
    )
    return run_generation(db, ai, vrow, req, verified_answer=item.get("expected_answer"))


@router.patch("/variants/{variant_id}")
def edit_variant(variant_id: str, body: EditVariantBody, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    v = assert_variant_access(db, user, variant_id, teacher_write=True)
    if v["status"] == "published":
        raise HTTPException(status.HTTP_409_CONFLICT, detail={"code": "already_published", "message": "Version déjà publiée."})
    content = dict(v.get("content") or {})
    for k, val in body.model_dump(exclude_none=True).items():
        content[k] = val
    # Re-validate structured schema (blocks unsafe HTML)
    try:
        AdaptedExercise.model_validate(content)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, detail={"code": "invalid_content", "message": str(e)}) from e
    updated = db.table("adapted_variants").update({
        "content": content,
        "title": content.get("title", v.get("title")),
        "rationale": content.get("adaptation_rationale", v.get("rationale")),
        "provenance": "teacher_edit",
        "status": "ready",
    }).eq("id", variant_id).execute().data[0]
    return updated


@router.post("/variants/{variant_id}/approve")
def approve_variant(variant_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    v = assert_variant_access(db, user, variant_id, teacher_write=True)
    if v["status"] in ("failed", "pending", "generating"):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail={"code": "cannot_approve", "message": "Impossible d'approuver une version non générée ou en échec."})
    updated = db.table("adapted_variants").update({
        "status": "approved",
        "approved_by": user.id,
        "approved_at": now_iso(),
    }).eq("id", variant_id).execute().data[0]
    audit(db, user.id, "variant.approved", "adapted_variants", variant_id)
    return updated


@router.post("/assignments/{assignment_id}/publish")
def publish_assignment(assignment_id: str, user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    a = assert_assignment_owner(db, user, assignment_id)
    variants = db.table("adapted_variants").select("*").eq("assignment_id", assignment_id).eq("is_current", True).execute().data
    approved = [v for v in variants if v["status"] in ("approved", "published")]
    if not approved:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail={"code": "no_approved_variants", "message": "Approuvez au moins une version adaptée avant de publier. Les versions non validées ne sont jamais publiées automatiquement."},
        )
    now = now_iso()
    published_ids = []
    for v in approved:
        if v["status"] != "published":
            db.table("adapted_variants").update({"status": "published", "published_at": now}).eq("id", v["id"]).execute()
            published_ids.append(v["id"])
            child = db.table("children").select("parent_id,pseudonym").eq("id", v["child_id"]).maybe_single().execute().data
            if child:
                prof = db.table("profiles").select("locale").eq("id", child["parent_id"]).maybe_single().execute()
                plang = ((prof.data or {}).get("locale") if prof else None) or "fr"
                db.table("notifications").insert({
                    "user_id": child["parent_id"],
                    "kind": "homework_published",
                    "title": tr(plang, "notif.homework_title", name=child["pseudonym"]),
                    "body": tr(plang, "notif.homework_body", title=a["title"]),
                    "link": f"/parent/homework/{v['id']}",
                }).execute()

    # Lock original assignment items after publication
    db.table("assignment_items").update({"locked": True}).eq("assignment_id", assignment_id).execute()
    updated = db.table("assignments").update({"status": "published", "published_at": now}).eq("id", assignment_id).execute().data[0]
    audit(db, user.id, "assignment.published", "assignments", assignment_id, {"published_count": len(published_ids)})
    return {"assignment": updated, "published_variant_ids": published_ids, "skipped_unapproved": len(variants) - len(approved)}


# ------------------------------------------------------------------ PDFs & Print Preview

def _render_variant_html(db: DB, v: dict, kind: str) -> str:
    child = db.table("children").select("pseudonym").eq("id", v["child_id"]).maybe_single().execute().data
    a11y = db.table("accessibility_preferences").select("text_scale").eq("child_id", v["child_id"]).maybe_single().execute()
    scale = float(((a11y.data or {}).get("text_scale") if a11y else 1.0) or 1.0)
    return render_worksheet_html(
        exercise=v.get("content") or {},
        student_ref=child["pseudonym"] if child else None,
        provenance=v.get("provenance"),
        include_correction=(kind == "correction"),
        text_scale=scale,
    )


@router.get("/variants/{variant_id}/print")
def print_preview_html(variant_id: str, kind: str = "worksheet", user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    v = assert_variant_access(db, user, variant_id)
    return Response(content=_render_variant_html(db, v, kind), media_type="text/html; charset=utf-8")


@router.get("/variants/{variant_id}/pdf")
def download_pdf(variant_id: str, kind: str = "worksheet", user: CurrentUser = Depends(get_current_user), db: DB = Depends(get_db)):
    v = assert_variant_access(db, user, variant_id)
    try:
        pdf = html_to_pdf_bytes(_render_variant_html(db, v, kind))
    except Exception as e:  # noqa: BLE001 - surfaced as a translatable error code
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, detail={"code": "pdf_failed", "message": "PDF rendering unavailable."}) from e
    fname = f"{'correction' if kind == 'correction' else 'worksheet'}-{variant_id[:8]}.pdf"
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


# ------------------------------------------------------------------ Resource Library

@router.get("/resources")
def list_resources(
    grade: str | None = None,
    subject: str | None = None,
    chapter: str | None = None,
    concept_id: str | None = None,
    language: str | None = None,
    user: CurrentUser = Depends(get_current_user),
    db: DB = Depends(get_db),
):
    q = db.table("curriculum_resources").select("*").order("chapter")
    if grade:
        q = q.eq("grade", grade)
    if subject:
        q = q.eq("subject", subject)
    if chapter:
        q = q.eq("chapter", chapter)
    if concept_id:
        q = q.eq("concept_id", concept_id)
    if language:
        q = q.eq("language", language)
    return q.execute().data


@router.post("/resources/{resource_id}/adapt")
def adapt_resource_for_child(
    resource_id: str,
    body: ResourceAdaptBody,
    user: CurrentUser = Depends(get_current_user),
    db: DB = Depends(get_db),
    ai: AIService = Depends(get_ai_service),
):
    child = assert_child_access(db, user, body.child_id)
    res = db.table("curriculum_resources").select("*").eq("id", resource_id).maybe_single().execute()
    if not res or not res.data:
        raise not_found("Ressource pédagogique")
    r = res.data
    content_lang = body.target_language or child.get("preferred_language", "fr")
    key = cache_key("resource", resource_id, child["id"], child.get("profile_version", 1), body.target_representation, content_lang)
    vrow = create_variant_row(db, child=child, assignment=None, item=None, mode="equivalent_practice", key=key, resource_id=resource_id)
    req = GenerationRequest(
        generation_mode="equivalent_practice",
        original_item={"question": "Calcule les trois quarts de 12.", "expected_answer": "9", "difficulty": r.get("difficulty", 1)},
        learning_objective=r["learning_objective"],
        concept_id=r.get("concept_id") or "fraction_of_quantity",
        target_representation=body.target_representation,
        target_difficulty=r.get("difficulty", 1),
        child=child_context(db, child),
        observations=observation_summaries(db, child["id"]),
        resource_ids=[resource_id],
        output_language=content_lang,
    )
    return run_generation(db, ai, vrow, req, verified_answer=None)
