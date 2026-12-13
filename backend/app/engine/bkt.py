"""Bayesian Knowledge Tracing (Corbett & Anderson, 1994) — standard 4-parameter model.

Equations (per skill, per learner):
  P(correct)        = P(L)(1-S) + (1-P(L))G                      (prediction, before observing)
  P(L | correct)    = P(L)(1-S) / [P(L)(1-S) + (1-P(L))G]
  P(L | incorrect)  = P(L)S / [P(L)S + (1-P(L))(1-G)]
  P(L_next)         = P(L|obs) + (1-P(L|obs))T                    (learning transition)

Limits (documented, not hidden): classic BKT has no item difficulty and no forgetting;
parameters below are illustrative priors, NOT calibrated on our population.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, asdict


@dataclass(frozen=True)
class BKTParams:
    initial_mastery: float = 0.30  # P(L0)
    guess: float = 0.20            # P(G)
    slip: float = 0.10             # P(S)
    learn: float = 0.05            # P(T)

    def __post_init__(self):
        for name, v in asdict(self).items():
            if not isinstance(v, (int, float)) or not math.isfinite(v) or not 0.0 <= v <= 1.0:
                raise ValueError(f"BKT parameter {name} must be a finite probability in [0,1], got {v!r}")
        if self.guess + self.slip >= 1.0:
            raise ValueError("BKT identifiability: guess + slip must be < 1")

    def as_dict(self) -> dict:
        return asdict(self)


DEFAULT_PARAMS = BKTParams()


def _check_prob(name: str, v: float) -> float:
    if not isinstance(v, (int, float)) or isinstance(v, bool) or not math.isfinite(v) or not 0.0 <= v <= 1.0:
        raise ValueError(f"{name} must be a finite probability in [0,1], got {v!r}")
    return float(v)


def predict_correct(mastery: float, guess: float = 0.20, slip: float = 0.10) -> float:
    """P(next answer correct) — the quantity to compare against binary outcomes (NOT mastery itself)."""
    mastery = _check_prob("mastery", mastery)
    return mastery * (1 - slip) + (1 - mastery) * guess


def update_mastery(prior: float, correct: bool, guess: float = 0.20, slip: float = 0.10,
                   learn: float = 0.05, is_learning_opportunity: bool = True) -> float:
    prior = _check_prob("prior", prior)
    guess, slip, learn = _check_prob("guess", guess), _check_prob("slip", slip), _check_prob("learn", learn)
    if correct:
        numerator = prior * (1 - slip)
        denominator = numerator + (1 - prior) * guess
    else:
        numerator = prior * slip
        denominator = numerator + (1 - prior) * (1 - guess)
    if denominator <= 0:
        raise ValueError("Invalid BKT observation probability")
    posterior = numerator / denominator
    if is_learning_opportunity:
        posterior = posterior + (1 - posterior) * learn
    return min(1.0, max(0.0, posterior))


def trace_update(prior: float, correct: bool, params: BKTParams = DEFAULT_PARAMS,
                 is_learning_opportunity: bool = True) -> dict:
    """Update with every intermediate value exposed (used by the transparency studio — real numbers only)."""
    p_correct = predict_correct(prior, params.guess, params.slip)
    if correct:
        num = prior * (1 - params.slip)
        den = num + (1 - prior) * params.guess
    else:
        num = prior * params.slip
        den = num + (1 - prior) * (1 - params.guess)
    posterior = num / den
    after = update_mastery(prior, correct, params.guess, params.slip, params.learn, is_learning_opportunity)
    return {
        "prior": prior,
        "predicted_p_correct": p_correct,
        "observation_correct": correct,
        "posterior_after_evidence": posterior,
        "learning_transition_applied": is_learning_opportunity,
        "mastery_after": after,
        "params": params.as_dict(),
    }
