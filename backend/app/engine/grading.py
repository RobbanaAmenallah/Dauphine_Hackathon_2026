"""Deterministic automatic grading. Uncertain answers are flagged for human review — never marked wrong."""
from __future__ import annotations

import re
from dataclasses import dataclass
from fractions import Fraction

_ARABIC_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩٫٬", "0123456789.,")


@dataclass(frozen=True)
class GradeResult:
    status: str            # 'validated' | 'needs_human_review'
    correct: bool | None   # None when needs_human_review
    normalized_answer: str | None
    method: str
    detail: str = ""


def parse_number(text: str) -> Fraction | None:
    """Parse integers, decimals, fractions ('2/4'), mixed numbers ('1 1/2') into an exact Fraction."""
    if text is None:
        return None
    s = str(text).translate(_ARABIC_DIGITS).strip().lower().replace("\u00a0", " ")
    s = s.replace(",", ".").replace("−", "-")
    if not s:
        return None
    try:
        m = re.fullmatch(r"(-?\d+)\s+(\d+)\s*/\s*(\d+)", s)
        if m:
            w, n, d = int(m[1]), int(m[2]), int(m[3])
            if d == 0:
                return None
            sign = -1 if w < 0 else 1
            return Fraction(w) + sign * Fraction(n, d)
        m = re.fullmatch(r"(-?\d+)\s*/\s*(\d+)", s)
        if m:
            return Fraction(int(m[1]), int(m[2])) if int(m[2]) else None
        if re.fullmatch(r"-?\d+(\.\d+)?", s):
            return Fraction(s)
    except (ValueError, ZeroDivisionError):
        return None
    return None


def grade_answer(given: str | None, expected: str | int | float, *, kind: str = "number",
                 choices: list[str] | None = None) -> GradeResult:
    if given is None or str(given).strip() == "":
        return GradeResult("needs_human_review", None, None, "empty", "Réponse vide : ni correcte ni incorrecte.")
    if kind in ("choice", "association"):
        g = str(given).strip().casefold()
        e = str(expected).strip().casefold()
        if choices is not None and g not in {c.strip().casefold() for c in choices}:
            return GradeResult("needs_human_review", None, g, "choice", "Valeur hors des choix proposés.")
        return GradeResult("validated", g == e, g, "choice_exact")
    exp = parse_number(str(expected))
    if exp is None:
        return GradeResult("needs_human_review", None, None, "config", "Réponse attendue non numérique.")
    got = parse_number(str(given))
    if got is None:
        return GradeResult("needs_human_review", None, None, "unparseable",
                           "Réponse non interprétable automatiquement : validation humaine requise.")
    return GradeResult("validated", got == exp, str(got), "exact_rational",
                       "Équivalence mathématique exacte (ex. 1/2 = 2/4).")
