"""Versioned data contracts between the web application and the external AI workstream.

Contract version: v1. These Pydantic models validate every AI response at the
application boundary. A response that fails validation is treated as a failed
state — never as success — and is never rendered.
Rendering is done exclusively from these structured fields (no HTML from models).
"""
from __future__ import annotations

from typing import Annotated, Literal, Union

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

CONTRACT_VERSION = "v1"

Representation = Literal["standard_text", "accessible_text", "diagram", "objects", "audio", "step_by_step", "multimodal"]
AssistanceLevel = Literal["independent", "repeated_instruction", "hint", "substantial_help", "not_completed"]
GenerationMode = Literal["adaptation", "equivalent_practice", "progression"]
AdaptiveAction = Literal[
    "KEEP_CURRENT_FORMAT", "TRY_ALTERNATIVE_FORMAT", "GENERATE_EQUIVALENT_PRACTICE", "PRACTICE_PREREQUISITE",
    "CONTRAST_SIMILAR_CONCEPT", "INCREASE_DIFFICULTY", "ADVANCE_TO_NEXT_CONCEPT", "REQUEST_TEACHER_REVIEW",
    "REQUEST_ADDITIONAL_OBSERVATION",
]
Provenance = Literal["live", "demo_fixture"]

_SAFE_TEXT_MAX = 1200


def _plain(v: str | None) -> str | None:
    """Reject markup: model output is rendered as plain text only."""
    if v is None:
        return v
    if "<" in v and ">" in v and any(t in v.lower() for t in ("<script", "<iframe", "<img", "<svg", "<a ", "<div", "<style", "javascript:")):
        raise ValueError("markup is not allowed in structured content")
    return v


class Strict(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)


# ---------------------------------------------------------------- visual specs
class FractionBar(Strict):
    type: Literal["fraction_bar"]
    parts: int = Field(ge=1, le=24)
    shaded: int = Field(ge=0, le=24)

    @model_validator(mode="after")
    def _check(self):
        if self.shaded > self.parts:
            raise ValueError("shaded parts cannot exceed total parts")
        return self


class FractionCircle(FractionBar):
    type: Literal["fraction_circle"]  # type: ignore[assignment]


ObjectKind = Literal["apple", "star", "pencil", "ball", "flower", "cookie"]


class Objects(Strict):
    type: Literal["objects"]
    object: ObjectKind = "apple"
    count: int = Field(ge=1, le=40)


class ObjectGroups(Strict):
    type: Literal["object_groups"]
    object: ObjectKind = "apple"
    total: int = Field(ge=1, le=40)
    groups: int = Field(ge=1, le=12)
    highlight_groups: int = Field(ge=0, le=12)

    @model_validator(mode="after")
    def _check(self):
        if self.total % self.groups:
            raise ValueError("objects must split evenly into groups")
        if self.highlight_groups > self.groups:
            raise ValueError("highlighted groups cannot exceed groups")
        return self


VisualSpec = Annotated[Union[FractionBar, FractionCircle, Objects, ObjectGroups], Field(discriminator="type")]


class Choice(Strict):
    id: str = Field(min_length=1, max_length=8)
    label: str = Field(min_length=1, max_length=80)


class ResponseSpec(Strict):
    type: Literal["choice", "short_answer", "count_objects", "tap_region"]
    choices: list[Choice] | None = None
    placeholder: str | None = None

    @model_validator(mode="after")
    def _check(self):
        if self.type == "choice" and not self.choices:
            raise ValueError("choice response requires choices")
        return self


class SourceReference(Strict):
    kind: Literal["original_assignment", "curriculum_resource", "concept", "teacher_correction"]
    id: str
    title: str


class ValidationCheck(Strict):
    name: str
    passed: bool
    detail: str | None = None


class ValidationReport(Strict):
    status: Literal["passed", "requires_review", "failed"]
    checks: list[ValidationCheck] = []
    validated_by: Literal["ai_service", "demo_fixture", "web_boundary"] = "ai_service"


class AdaptedExercise(Strict):
    """Structured exercise produced by the AI generation pipeline (or teacher edit)."""

    contract_version: Literal["v1"] = "v1"
    concept_id: str
    learning_objective: str = Field(min_length=3, max_length=400)
    generation_mode: GenerationMode
    representation: Representation
    difficulty: int = Field(ge=1, le=5)
    language: Literal["fr", "ar"] = "fr"
    title: str = Field(min_length=1, max_length=160)
    instruction: str = Field(min_length=3, max_length=_SAFE_TEXT_MAX)
    steps: list[str] = Field(default_factory=list, max_length=8)
    visual: VisualSpec | None = None
    response: ResponseSpec
    audio_script: str | None = Field(default=None, max_length=_SAFE_TEXT_MAX)
    hints: list[str] = Field(default_factory=list, max_length=4)
    expected_answer: str = Field(min_length=1, max_length=80)
    correction_explanation: str = Field(min_length=3, max_length=_SAFE_TEXT_MAX)
    adaptation_rationale: str = Field(min_length=3, max_length=_SAFE_TEXT_MAX)
    accommodations_applied: list[str] = Field(default_factory=list)
    source_references: list[SourceReference] = Field(default_factory=list)
    validation: ValidationReport

    _plain_fields = field_validator("instruction", "title", "audio_script", "correction_explanation", "adaptation_rationale", "learning_objective")(lambda v: _plain(v))  # noqa: E731

    @field_validator("steps", "hints")
    @classmethod
    def _plain_list(cls, v: list[str]) -> list[str]:
        return [_plain(x) or "" for x in v]


CHILD_HIDDEN_FIELDS = {"expected_answer", "correction_explanation", "adaptation_rationale", "validation", "source_references"}


def child_view(exercise: dict) -> dict:
    """Strip adult-only fields before sending an exercise to the supervised child screen."""
    return {k: v for k, v in exercise.items() if k not in CHILD_HIDDEN_FIELDS}


# ---------------------------------------------------------------- extraction
class ExtractedItem(Strict):
    question: str = Field(min_length=1, max_length=_SAFE_TEXT_MAX)
    instructions: str | None = None
    numbers: list[float] = Field(default_factory=list)
    expected_answer: str | None = None
    correction_explanation: str | None = None
    concept_id: str | None = None
    learning_objective: str | None = None
    difficulty: int = Field(default=2, ge=1, le=5)
    source_page: int | None = Field(default=None, ge=1)
    uncertain_fields: list[str] = Field(default_factory=list)


class ExtractionResult(Strict):
    contract_version: Literal["v1"] = "v1"
    title: str = Field(min_length=1, max_length=160)
    subject: str = "Mathématiques"
    items: list[ExtractedItem] = Field(min_length=1, max_length=30)
    provenance: Provenance
    warnings: list[str] = Field(default_factory=list)


# ---------------------------------------------------------------- generation request
class ChildContext(Strict):
    """Authorized, minimal child context sent to the AI service. Never includes medical data."""

    child_ref: str  # pseudonymous reference (internal id), never the name
    grade: str
    language: Literal["fr", "ar"]
    required_accommodations: list[str] = []
    accessibility: dict = {}
    stated_content_preferences: list[str] = []
    interests: list[str] = []
    profile_version: int = 1
    # Optional, backward-compatible: educational adaptation hints from the Individual Learning Profile
    # (suggested_representation only when evidence is sufficient; never a diagnosis or a score).
    learning_profile: dict = {}


class ObservationSummary(Strict):
    concept_id: str
    representation: Representation
    difficulty: int
    attempts: int
    independent_successes: int
    assisted_successes: int
    unsuccessful: int


class GenerationRequest(Strict):
    contract_version: Literal["v1"] = "v1"
    generation_mode: GenerationMode
    original_item: dict | None = None  # verified teacher item (question, expected_answer, objective...)
    learning_objective: str
    concept_id: str
    verified_correction: str | None = None
    target_representation: Representation | None = None
    target_difficulty: int | None = None
    adaptive_action: AdaptiveAction | None = None
    child: ChildContext
    observations: list[ObservationSummary] = []
    resource_ids: list[str] = []
    output_language: Literal["fr", "ar"] = "fr"


# ---------------------------------------------------------------- feedback loop
class ConfirmedAttempt(Strict):
    contract_version: Literal["v1"] = "v1"
    attempt_id: str
    idempotency_key: str
    child_ref: str
    concept_id: str
    exercise_id: str | None
    variant_id: str | None
    difficulty: int
    representation: Representation
    is_correct: bool | None
    assistance: AssistanceLevel
    confirmed_by_role: Literal["parent", "teacher"]
    timestamp: str


class SupportingObservation(Strict):
    kind: Literal["attempt", "assessment", "parent_observation", "teacher_observation", "accommodation", "graph"]
    text: str = Field(min_length=1, max_length=400)
    source_id: str | None = None


class NextExerciseRequest(Strict):
    generation_mode: GenerationMode
    concept_id: str
    representation: Representation
    difficulty: int = Field(ge=1, le=5)


class Recommendation(Strict):
    contract_version: Literal["v1"] = "v1"
    action: AdaptiveAction
    target_concept_id: str
    representation: Representation | None = None
    difficulty: int | None = Field(default=None, ge=1, le=5)
    supporting_observations: list[SupportingObservation] = Field(default_factory=list)
    explanation: str = Field(min_length=3, max_length=_SAFE_TEXT_MAX)
    requires_teacher_review: bool = False
    next_exercise: NextExerciseRequest | None = None
    provenance: Provenance

    _plain_expl = field_validator("explanation")(lambda v: _plain(v))  # noqa: E731


class AttemptHistoryItem(Strict):
    concept_id: str
    representation: Representation
    difficulty: int
    is_correct: bool | None
    assistance: AssistanceLevel
    exercise_ref: str | None = None
    timestamp: str


class RecommendationRequest(Strict):
    contract_version: Literal["v1"] = "v1"
    child: ChildContext
    trigger: Literal["confirmed_attempt", "assessment_completed", "manual"]
    attempt: ConfirmedAttempt | None = None
    history: list[AttemptHistoryItem] = []
    assessment_observations: list[dict] = []
    current_concept_id: str
    # Language of the human-readable explanation (interface language of the requester).
    output_language: Literal["fr", "ar"] = "fr"


class TextSummary(Strict):
    contract_version: Literal["v1"] = "v1"
    summary: str = Field(min_length=1, max_length=2000)
    suggested_action: str | None = None
    source_ids: list[str] = []
    provenance: Provenance

    _plain_s = field_validator("summary", "suggested_action")(lambda v: _plain(v))  # noqa: E731


class AnswerExtraction(Strict):
    contract_version: Literal["v1"] = "v1"
    proposed_answer: str | None
    confidence_note: str
    provenance: Provenance
