"""Query builder + Adaptive Content Controller (deterministic rules, not an agent).

Hard constraints (indispensable accommodations) always override soft preferences and LLM output.
"""
from __future__ import annotations

from app.engine.decision import Decision
from app.engine.models import SKILLS, AdaptationPlan, LearnerProfile

_SKILL_QUERY = {
    "counting": "compter des objets un par un, correspondance terme à terme, niveau primaire",
    "addition_basic": "comprendre l'addition comme la réunion de deux quantités, niveau primaire",
    "equal_parts": "partager un tout en parts égales, niveau primaire",
    "fractions_understanding": "comprendre une fraction comme une représentation de parts égales, niveau primaire",
    "fractions_compare": "comparer des fractions de même dénominateur, niveau primaire",
}
_REP_ACCESS = {
    "visual_objects": "présentation avec objets concrets (approche concret-imagé-abstrait)",
    "step_sequence": "présentation séquentielle étape par étape",
    "diagram": "représentation schématique simple",
    "abstract_text": "présentation textuelle claire",
}


def build_queries(skill_id: str, representation: str, profile: LearnerProfile, scaffolding_level: int = 0) -> dict[str, str]:
    """Template-based, no manual user input. Contains functional needs only — no names, no medical data."""
    req = profile.accessibility_requirements
    ped = _SKILL_QUERY.get(skill_id, skill_id.replace("_", " "))
    parts = [_REP_ACCESS.get(representation, representation)]
    if req.short_instructions:
        parts.append("consignes courtes")
    if req.audio_support:
        parts.append("support audio")
    if req.reduced_visual_distraction:
        parts.append("réduire les distractions visuelles")
    if req.sequential_presentation:
        parts.append("présentation séquentielle")
    if scaffolding_level:
        parts.append("étayage progressif et indices")
    return {"pedagogical": ped, "accessibility": "Présenter : " + ", ".join(parts)}


def build_plan(skill_id: str, source_id: str, representation: str, profile: LearnerProfile,
               decision: Decision | None = None) -> AdaptationPlan:
    req = profile.accessibility_requirements
    required = ["text"]
    if req.audio_support:
        required.append("audio")
    preferred = [r for r in profile.preferred_representations if r != representation]
    return AdaptationPlan(
        source_id=source_id, skill_id=skill_id, representation=representation,  # type: ignore[arg-type]
        required_modalities=required, preferred_modalities=preferred,
        hard_constraints={
            "audio_required": req.audio_support,
            "short_sentences": req.short_instructions,
            "animations_allowed": req.animations_allowed,
            "reduced_visual_distraction": req.reduced_visual_distraction,
            "sequential_presentation": req.sequential_presentation,
            "never_reveal_answer": True,
            "color_never_sole_cue": True,
        },
        soft_preferences={"preferred_representations": list(profile.preferred_representations),
                          "display": profile.display_preferences.model_dump()},
        short_sentences=req.short_instructions, animations_allowed=req.animations_allowed,
        scaffolding_level=decision.scaffolding_level if decision else 0,
        preserve_original_operands=decision.preserve_original_operands if decision else True,
    )
