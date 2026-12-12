"""Observed-indicator presentation for the learning profile.

These are simple, human-readable counts computed from stored, adult-confirmed
observations. They are display aggregations only: no mastery probability, no
score, no learning-style label. The adaptive decisions themselves come from the
AI workstream service.
"""
from __future__ import annotations

from collections import defaultdict

from app.db import DB
from app.i18n import tr

REP_LABELS = {
    "standard_text": "Texte standard", "accessible_text": "Texte accessible", "diagram": "Schéma",
    "objects": "Objets concrets", "audio": "Audio", "step_by_step": "Étapes guidées", "multimodal": "Supports combinés",
}
ASSIST_LABELS = {
    "independent": "En autonomie", "repeated_instruction": "Consigne répétée", "hint": "Avec un indice",
    "substantial_help": "Avec beaucoup d'aide", "not_completed": "Non terminé",
}
MIN_OBSERVATIONS = 3


def attempts_for(db: DB, child_id: str) -> list[dict]:
    return db.table("exercise_attempts").select("*").eq("child_id", child_id).order("created_at").execute().data


def assessment_responses_for(db: DB, child_id: str) -> list[dict]:
    return db.table("assessment_responses").select("*").eq("child_id", child_id).order("created_at").execute().data


def representation_observations(attempts: list[dict]) -> list[dict]:
    """Group by concept + representation + difficulty (never compared across difficulty without qualification)."""
    groups: dict[tuple, dict] = {}
    for a in attempts:
        key = (a["concept_id"], a["representation"], a["difficulty"])
        g = groups.setdefault(key, {"concept_id": key[0], "representation": key[1], "difficulty": key[2], "attempts": 0,
                                    "independent_successes": 0, "assisted_successes": 0, "unsuccessful": 0})
        g["attempts"] += 1
        if a.get("is_correct") and a["assistance"] == "independent":
            g["independent_successes"] += 1
        elif a.get("is_correct"):
            g["assisted_successes"] += 1
        else:
            g["unsuccessful"] += 1
    return list(groups.values())


def indicator_statements(attempts: list[dict], concept_labels: dict[str, str], lang: str = "fr") -> list[dict]:
    """Plain-language statements (localized) with a stable `code` and `params` for clients."""
    out: list[dict] = []
    if not attempts:
        return [{"kind": "insufficient", "code": "ind.insufficient", "params": {}, "text": tr(lang, "ind.insufficient")}]
    by_concept: dict[str, list[dict]] = defaultdict(list)
    for a in attempts:
        by_concept[a["concept_id"]].append(a)
    for cid, items in by_concept.items():
        recent = items[-5:]
        ok = sum(1 for a in recent if a.get("is_correct"))
        indep = sum(1 for a in recent if a.get("is_correct") and a["assistance"] == "independent")
        label = concept_labels.get(cid, cid)
        params = {"label": label, "ok": ok, "n": len(recent), "indep": indep}
        out.append({"kind": "success", "concept_id": cid, "code": "ind.success", "params": params, "text": tr(lang, "ind.success", **params)})
        helped = sum(1 for a in recent if a["assistance"] in ("repeated_instruction", "hint", "substantial_help"))
        if helped:
            hp = {"label": label, "helped": helped, "n": len(recent)}
            out.append({"kind": "assistance", "concept_id": cid, "code": "ind.assistance", "params": hp, "text": tr(lang, "ind.assistance", **hp)})
    reps = representation_observations(attempts)
    by_rep: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    for r in reps:
        by_rep[r["representation"]][0] += r["attempts"]
        by_rep[r["representation"]][1] += r["independent_successes"]
    enough = {k: v for k, v in by_rep.items() if v[0] >= MIN_OBSERVATIONS}
    if len(enough) >= 1 and len(by_rep) >= 2:
        best = max(enough.items(), key=lambda kv: kv[1][1] / kv[1][0])
        bp = {"rep": tr(lang, f"rep.{best[0]}"), "indep": best[1][1], "n": best[1][0]}
        out.append({"kind": "representation", "representation": best[0], "code": "ind.best_rep", "params": bp, "text": tr(lang, "ind.best_rep", **bp)})
    else:
        out.append({"kind": "insufficient", "code": "ind.compare_insufficient", "params": {}, "text": tr(lang, "ind.compare_insufficient")})
    return out


def assessment_summary(responses: list[dict], lang: str = "fr") -> dict:
    """Adult-only summary of the initial adventure: observations and uncertainties kept separate."""
    observed, uncertain = [], []
    for r in responses:
        rep = tr(lang, f"rep.{r['representation']}")
        if r["outcome"] in ("skipped", "unclear"):
            uncertain.append({"item_id": r["item_id"], "representation": r["representation"], "outcome": r["outcome"],
                              "text": tr(lang, "sum.skipped" if r["outcome"] == "skipped" else "sum.unclear", rep=rep)})
            continue
        detail = tr(lang, "sum.correct" if r["outcome"] == "correct" else "sum.incorrect")
        extra = []
        if r.get("attempts", 1) > 1:
            extra.append(tr(lang, "sum.attempts", n=r["attempts"]))
        if r.get("help_requested"):
            extra.append(tr(lang, "sum.help"))
        if r.get("instruction_replays"):
            extra.append(tr(lang, "sum.replays", n=r["instruction_replays"]))
        sep = "، " if lang == "ar" else ", "
        colon = ": " if lang == "ar" else " : "
        observed.append({"item_id": r["item_id"], "representation": r["representation"], "outcome": r["outcome"],
                         "help_requested": bool(r.get("help_requested")),
                         "text": f"{rep}{colon}{detail}" + (f" ({sep.join(extra)})" if extra else "")})
    if len(observed) < MIN_OBSERVATIONS:
        uncertain.append({"item_id": None, "text": tr(lang, "sum.few")})
    return {"observed": observed, "uncertainties": uncertain, "provisional": True}
