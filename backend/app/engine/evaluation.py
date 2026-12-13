"""Evaluation metrics computed from REAL persisted data only. Insufficient data is reported, never invented."""
from __future__ import annotations

import math

MIN_BKT_OBSERVATIONS = 20


def brier_score(preds: list[float], outcomes: list[bool]) -> float:
    return sum((p - (1.0 if o else 0.0)) ** 2 for p, o in zip(preds, outcomes)) / len(preds)


def log_loss(preds: list[float], outcomes: list[bool], eps: float = 1e-12) -> float:
    s = 0.0
    for p, o in zip(preds, outcomes):
        p = min(1 - eps, max(eps, p))
        s += -(math.log(p) if o else math.log(1 - p))
    return s / len(preds)


def precision_at_k(retrieved_ids: list[str], relevant_ids: set[str], k: int) -> float:
    top = retrieved_ids[:k]
    return sum(1 for r in top if r in relevant_ids) / k if k else 0.0


def recall_at_k(retrieved_ids: list[str], relevant_ids: set[str], k: int) -> float:
    return len(set(retrieved_ids[:k]) & relevant_ids) / len(relevant_ids) if relevant_ids else 0.0


def bkt_evaluation(attempts: list[dict]) -> dict:
    """Prediction P(correct) was stored BEFORE the answer was observed (see adaptive_attempts.p_correct_predicted)."""
    obs = [a for a in attempts if a.get("counted_in_bkt") and a.get("correct") is not None]
    base = {"n_observations": len(obs), "data_kind": "experimental — fictional demo profiles, NOT a study on children"}
    if len(obs) < MIN_BKT_OBSERVATIONS:
        return {**base, "status": "insufficient_data", "required": MIN_BKT_OBSERVATIONS}
    preds = [a["p_correct_predicted"] for a in obs]
    outs = [bool(a["correct"]) for a in obs]
    acc = sum((p >= 0.5) == o for p, o in zip(preds, outs)) / len(obs)
    return {**base, "status": "computed", "brier": round(brier_score(preds, outs), 4), "log_loss": round(log_loss(preds, outs), 4),
            "next_answer_accuracy": round(acc, 4), "calibration": "not evaluated (needs a separate calibration split)"}


# Small hand-annotated functional test set (author's judgement): query -> ids judged relevant.
ACCESSIBILITY_QA = [
    ("consignes courtes support audio dyslexie", {"ACC-BDA-02", "ACC-UDL-02"}),
    ("présentation séquentielle limiter les distractions autisme", {"ACC-NAS-01", "ACC-NAS-02"}),
    ("objets concrets puis schémas puis symboles", {"ACC-CPA-01"}),
]


def rag_functional_eval(kb, k: int = 3) -> dict:
    rows = []
    for q, rel in ACCESSIBILITY_QA:
        res = kb.accessibility.search(q, k)
        ids = [h["chunk_id"] for h in res["hits"]]
        rows.append({"query": q, f"precision@{k}": round(precision_at_k(ids, rel, k), 3), f"recall@{k}": round(recall_at_k(ids, rel, k), 3),
                     "latency_ms": res["latency_ms"], "embedding_model": res["embedding_model"]})
    return {"status": "functional_test", "n_queries": len(rows), "rows": rows,
            "note": "Jeu d'annotation minuscule (3 requêtes) écrit par les auteurs : test fonctionnel, pas un résultat scientifique."}
