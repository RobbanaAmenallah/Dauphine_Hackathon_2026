"""Shared typed models for the adaptive engine (no PII: pseudonymous learner ids only)."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Representation = Literal["abstract_text", "visual_objects", "step_sequence", "diagram"]
ALL_REPRESENTATIONS: tuple[str, ...] = ("abstract_text", "visual_objects", "step_sequence", "diagram")

# Prerequisite table (small, explicit — no graph neural network needed).
SKILLS: dict[str, dict] = {
    "counting": {"label_fr": "Compter des objets", "prerequisites": []},
    "addition_basic": {"label_fr": "Additionner deux quantités", "prerequisites": ["counting"]},
    "equal_parts": {"label_fr": "Parts égales", "prerequisites": []},
    "fractions_understanding": {"label_fr": "Comprendre une fraction", "prerequisites": ["equal_parts"]},
    "fractions_compare": {"label_fr": "Comparer des fractions", "prerequisites": ["fractions_understanding"]},
}


class AccessibilityRequirements(BaseModel):
    """HARD constraints: indispensable accommodations, confirmed by an authorised adult. Never dropped."""
    model_config = ConfigDict(extra="forbid")
    audio_support: bool = False
    short_instructions: bool = False
    reduced_visual_distraction: bool = False
    animations_allowed: bool = True
    sequential_presentation: bool = False


class DisplayPreferences(BaseModel):
    font_size: Literal["normal", "large", "xlarge"] = "normal"
    line_spacing: float = Field(default=1.5, ge=1.0, le=3.0)
    background: str = "soft_cream"


class LearnerProfile(BaseModel):
    """Structured, adult-editable profile. Requirements ≠ preferences ≠ performance ≠ mastery estimates."""
    learner_id: str
    language: Literal["fr", "ar"] = "fr"
    accessibility_requirements: AccessibilityRequirements = Field(default_factory=AccessibilityRequirements)
    preferred_representations: list[Representation] = Field(default_factory=list)  # SOFT preferences
    display_preferences: DisplayPreferences = Field(default_factory=DisplayPreferences)
    observations: list[str] = Field(default_factory=list)
    profile_version: int = 1


class AdaptationPlan(BaseModel):
    """Output of the deterministic Adaptive Content Controller."""
    source_id: str
    skill_id: str
    representation: Representation
    required_modalities: list[str]
    preferred_modalities: list[str]
    hard_constraints: dict
    soft_preferences: dict
    short_sentences: bool
    animations_allowed: bool
    scaffolding_level: int = 0
    preserve_learning_objective: bool = True
    preserve_source_facts: bool = True
    preserve_structure: bool = True
    preserve_original_operands: bool = True
