"""Layered automatic validation: schema, structure, mathematics, accessibility, semantic leak checks."""
from __future__ import annotations

import re

from app.engine.generation import ANIMATED, ExerciseSpec, answer_for
from app.engine.models import AdaptationPlan


def validate_exercise(spec: ExerciseSpec, plan: AdaptationPlan, *, expected_operands: list[int]) -> dict:
    checks: list[dict] = []

    def add(layer, name, ok, detail=""):
        checks.append({"layer": layer, "name": name, "passed": bool(ok), "detail": detail})

    # schema is enforced by pydantic at construction; record it
    add("schema", "exercise_spec_valid", True, "ExerciseSpec validé")
    comps = [b.component for b in spec.blocks]
    add("structural", "has_text_block", "text_block" in comps)
    add("structural", "known_components_only", not (set(comps) & ANIMATED))
    add("structural", "source_id_preserved", spec.source_id == plan.source_id)
    add("structural", "skill_preserved", spec.skill_id == plan.skill_id)
    # mathematics: rendered quantities == operands; expected answer computable
    add("math", "operands_preserved", spec.operands == expected_operands, f"{spec.operands} vs {expected_operands}")
    for b in spec.blocks:
        if b.component == "object_groups":
            add("math", "object_groups_match_operands", list(b.groups) == expected_operands, f"rendered={b.groups}")
        if b.component == "number_line" and spec.skill_id == "addition_basic":
            add("math", "number_line_consistent", b.jumps == expected_operands and b.end >= sum(expected_operands))
        if b.component == "interactive_counting":
            add("math", "counting_matches", b.count == expected_operands[0])
    try:
        answer_for(spec.skill_id, expected_operands)
        add("math", "answer_computable", True)
    except Exception as e:  # noqa: BLE001
        add("math", "answer_computable", False, str(e))
    # accessibility
    req = plan.hard_constraints
    if req.get("audio_required"):
        add("accessibility", "audio_present", "audio_block" in comps)
    if not req.get("animations_allowed", True):
        add("accessibility", "no_animation", not (set(comps) & ANIMATED))
    if req.get("sequential_presentation") and spec.representation == "step_sequence":
        add("accessibility", "sequence_present", "step_sequence" in comps)
    if req.get("short_sentences"):
        longest = max(len(t.split()) for t in [spec.question] + [b.text for b in spec.blocks if b.component == "text_block"])
        add("accessibility", "short_sentences", longest <= 14, f"{longest} mots max")
    add("accessibility", "visuals_have_text_alternative",
        all(getattr(b, "label", "") for b in spec.blocks if b.component in ("object_groups", "number_line", "fraction_circle", "interactive_counting")))
    # semantic: no answer disclosure in any child-visible text
    ans = str(answer_for(spec.skill_id, expected_operands)) if spec.skill_id in ("addition_basic", "counting") else None
    visible = " ".join([spec.question, *spec.hints, *[getattr(b, "text", "") + getattr(b, "script", "") + " ".join(getattr(b, "steps", [])) for b in spec.blocks]])
    leaked = bool(ans) and bool(re.search(rf"(?<!\d){re.escape(ans)}(?!\d)", visible)) and spec.skill_id == "addition_basic"
    add("semantic", "no_answer_disclosure", not leaked)
    return {"status": "passed" if all(c["passed"] for c in checks) else "failed", "checks": checks,
            "validated_by": "rules (deterministic) — semantic LLM checks not run"}
