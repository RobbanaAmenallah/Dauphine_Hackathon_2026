"""Continuous feedback loop orchestration (web side).

1. Persist an adult-confirmed exercise attempt idempotently.
2. Call the external AI service (`recommend`) with the child's authorized history.
3. Persist the returned explainable recommendation (with provenance and supporting observations).
4. If the recommendation includes a `next_exercise` and does not block on teacher review,
   optionally generate a practice exercise via the AI service and store it for review.
"""
from __future__ import annotations

from app.db import DB, UniqueViolation, now_iso
from app.integrations.ai_client import AIService, AIServiceError
from app.integrations.contracts import (
    AttemptHistoryItem,
    ConfirmedAttempt,
    GenerationRequest,
    RecommendationRequest,
)
from app.services.generation_service import (
    cache_key,
    child_context,
    create_variant_row,
    observation_summaries,
    run_generation,
)
from app.services.profile_service import assessment_responses_for, attempts_for


def record_confirmed_attempt(
    db: DB,
    ai: AIService,
    *,
    child: dict,
    concept_id: str,
    representation: str,
    difficulty: int,
    child_answer: str | None,
    is_correct: bool | None,
    assistance: str,
    completion_mode: str,
    answer_source: str,
    confirmed_by: str,
    confirmed_role: str,
    observation: str | None,
    idempotency_key: str,
    variant_id: str | None = None,
    assignment_id: str | None = None,
    generate_next: bool = True,
    ui_lang: str = "fr",
    content_lang: str = "fr",
) -> dict:
    """Idempotent attempt recording + external adaptive recommendation."""
    existing = db.table("exercise_attempts").select("*").eq("idempotency_key", idempotency_key).maybe_single().execute()
    if existing and existing.data:
        att = existing.data
        rec = db.table("educational_recommendations").select("*").eq("triggered_by_attempt", att["id"]).maybe_single().execute()
        return {"attempt": att, "recommendation": rec.data if rec else None, "next_variant": None, "duplicate": True, "ai_error": None}

    row = {
        "child_id": child["id"],
        "variant_id": variant_id,
        "assignment_id": assignment_id,
        "concept_id": concept_id,
        "representation": representation,
        "difficulty": difficulty,
        "child_answer": child_answer,
        "is_correct": is_correct,
        "assistance": assistance,
        "completion_mode": completion_mode,
        "answer_source": answer_source,
        "confirmed_by": confirmed_by,
        "confirmed_role": confirmed_role,
        "observation": observation,
        "idempotency_key": idempotency_key,
        "created_at": now_iso(),
    }
    try:
        attempt = db.table("exercise_attempts").insert(row).execute().data[0]
    except UniqueViolation:
        att = db.table("exercise_attempts").select("*").eq("idempotency_key", idempotency_key).maybe_single().execute().data
        rec = db.table("educational_recommendations").select("*").eq("triggered_by_attempt", att["id"]).maybe_single().execute()
        return {"attempt": att, "recommendation": rec.data if rec else None, "next_variant": None, "duplicate": True, "ai_error": None}

    # Continuous update of the CURRENT learning profile (the initial baseline stays unchanged).
    try:
        from app.api.initial_assessment import refresh_current_profile

        refresh_current_profile(db, child["id"])
    except Exception:  # noqa: BLE001 - profile refresh must never block attempt recording
        pass

    if observation:
        db.table("parent_teacher_observations").insert({
            "child_id": child["id"],
            "author_id": confirmed_by,
            "author_role": confirmed_role,
            "content": observation,
            "context": "homework",
            "concept_id": concept_id,
            "shared": True,
        }).execute()

    history_rows = attempts_for(db, child["id"])
    req = RecommendationRequest(
        child=child_context(db, child),
        trigger="confirmed_attempt",
        attempt=ConfirmedAttempt(
            attempt_id=attempt["id"],
            idempotency_key=idempotency_key,
            child_ref=child["id"],
            concept_id=concept_id,
            exercise_id=assignment_id,
            variant_id=variant_id,
            difficulty=difficulty,
            representation=representation,  # type: ignore[arg-type]
            is_correct=is_correct,
            assistance=assistance,  # type: ignore[arg-type]
            confirmed_by_role=confirmed_role,  # type: ignore[arg-type]
            timestamp=attempt["created_at"],
        ),
        history=[
            AttemptHistoryItem(
                concept_id=h["concept_id"],
                representation=h["representation"],
                difficulty=h["difficulty"],
                is_correct=h.get("is_correct"),
                assistance=h["assistance"],
                exercise_ref=h.get("variant_id") or h.get("assignment_id") or h["id"],
                timestamp=h["created_at"],
            )
            for h in history_rows
        ],
        assessment_observations=assessment_responses_for(db, child["id"]),
        current_concept_id=concept_id,
        output_language=ui_lang,
    )

    try:
        rec = ai.recommend(req)
    except AIServiceError as e:
        return {"attempt": attempt, "recommendation": None, "next_variant": None, "duplicate": False,
                "ai_error": {"code": e.code, "message": e.message, "retryable": e.retryable}}

    saved_rec = db.table("educational_recommendations").insert({
        "child_id": child["id"],
        "action": rec.action,
        "target_concept_id": rec.target_concept_id,
        "representation": rec.representation,
        "difficulty": rec.difficulty,
        "supporting_observations": [o.model_dump() for o in rec.supporting_observations],
        "explanation": rec.explanation,
        "requires_teacher_review": rec.requires_teacher_review,
        "status": "proposed",
        "provenance": rec.provenance,
        "contract_version": rec.contract_version,
        "triggered_by_attempt": attempt["id"],
        "language": ui_lang,
    }).execute().data[0]

    next_variant = None
    if generate_next and rec.next_exercise and not rec.requires_teacher_review:
        concept_row = db.table("educational_concepts").select("*").eq("id", rec.next_exercise.concept_id).maybe_single().execute()
        obj = (concept_row.data.get("learning_objective") if concept_row and concept_row.data else None) or "Pratiquer le concept ciblé."
        res_rows = db.table("curriculum_resources").select("id").eq("concept_id", rec.next_exercise.concept_id).execute().data
        key = cache_key("practice", child["id"], child.get("profile_version", 1), rec.next_exercise.concept_id,
                        rec.next_exercise.representation, rec.next_exercise.difficulty, attempt["id"], content_lang)
        vrow = create_variant_row(db, child=child, assignment=None, item=None, mode=rec.next_exercise.generation_mode,
                                  key=key, recommendation_id=saved_rec["id"])
        gen_req = GenerationRequest(
            generation_mode=rec.next_exercise.generation_mode,
            original_item={"question": "Calcule les trois quarts de 12.", "expected_answer": "9", "difficulty": rec.next_exercise.difficulty},
            learning_objective=obj,
            concept_id=rec.next_exercise.concept_id,
            target_representation=rec.next_exercise.representation,
            target_difficulty=rec.next_exercise.difficulty,
            adaptive_action=rec.action,
            child=child_context(db, child),
            observations=observation_summaries(db, child["id"]),
            resource_ids=[r["id"] for r in res_rows[:2]],
            output_language=content_lang,
        )
        next_variant = run_generation(db, ai, vrow, gen_req, verified_answer=None)

    return {"attempt": attempt, "recommendation": saved_rec, "next_variant": next_variant, "duplicate": False, "ai_error": None}
