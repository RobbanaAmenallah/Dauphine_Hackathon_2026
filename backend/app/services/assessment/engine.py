"""Transparent, deterministic adaptive mission-selection policy.

Inputs: child age/grade, questionnaire (priorities, school difficulties, accessibility needs),
current observations (status, correctness, assistance), session time, skips.
Output: one `Decision` with an explicit `reason_code` that is stored in the session's
decision log. The engine NEVER invents results; it only chooses what to present next.

Rules (summary)
- Core plan: one entry game per world (6 worlds) + the Treasure world, where the SAME
  educational objective is observed through several presentation formats.
- A skip / break / "not completed" is never a failure: the world is closed as "not assessed"
  for that game and the child moves on.
- Non-treasure game, first valid observation:
    independent & correct  → +1 difficulty once if the world matches a parent priority, else move on
    incorrect / assisted   → one easier comparable activity ("easier_entry")
- Treasure world (objective preserved, numbers always different):
    text first (or illustration for 5–7 years) → if not independent: illustration, then
    manipulation to collect comparable evidence; if text independent: compare with illustration
    then audio; steps last. Audio is not proposed when audio is disabled or a hearing
    accommodation is declared (recorded as not assessed). Several unsuccessful formats at the
    same level → an easier prerequisite level and a request for parent clarification.
- Three skips in a row → suggest a break. Core done or >20 active minutes → offer to stop.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass, field

from app.services.assessment.bank import FORMATS, GAME_META, WORLDS, age_band

VALID = {"completed_independently", "completed_after_clarification", "completed_with_hint",
         "completed_with_substantial_assistance", "answer_supplied_by_adult"}
NOT_FAILURE = {"skipped", "not_completed", "not_applicable", "not_assessed"}
CORE_TIME_LIMIT_S = 20 * 60
MAX_TREASURE = 6

PRIORITY_WORLDS = {
    "understanding_lessons": ["attention", "treasure"], "homework_independence": ["village", "attention"],
    "reading_accessibility": ["treasure", "attention"], "math_understanding": ["treasure"],
    "organization": ["village", "memory"], "confidence": [], "participation": ["workshop"],
    "accommodations": ["treasure", "shapes"],
}
DIFFICULTY_WORLDS = {
    "oral_instructions": "attention", "remembering_instructions": "memory", "multi_step": "attention",
    "organizing_materials": "village", "math": "treasure", "writing": "workshop", "copying_board": "shapes",
    "reading_instructions": "treasure", "homework_completion": "village", "engagement": "attention",
}


@dataclass
class Decision:
    action: str                    # present | suggest_break | offer_stop | complete
    reason_code: str
    world: str | None = None
    game: str | None = None
    difficulty: int | None = None
    format: str | None = None
    params: dict = field(default_factory=dict)
    ask_parent: bool = False
    optional: bool = False

    def to_dict(self) -> dict:
        return asdict(self)


def is_independent_success(o: dict) -> bool:
    return o.get("is_correct") is True and o.get("completion_status") == "completed_independently"


def is_valid(o: dict) -> bool:
    return o.get("completion_status") in VALID


def audio_available(questionnaire: dict, prefs: dict) -> bool:
    acc = set((questionnaire.get("accessibility") or []))
    if "hearing_accommodation" in acc or prefs.get("quiet_mode") or prefs.get("audio_enabled") is False:
        return False
    return True


def focus_worlds(questionnaire: dict) -> set[str]:
    out: set[str] = set()
    for p in questionnaire.get("priorities") or []:
        out.update(PRIORITY_WORLDS.get(p, []))
    for d in questionnaire.get("school_difficulties") or []:
        if d in DIFFICULTY_WORLDS:
            out.add(DIFFICULTY_WORLDS[d])
    return out


def start_difficulty(game: str, age: int | None) -> int:
    band = age_band(age)
    if game == "math_task":
        return 1 if band == "5-7" else 2 if band == "11-13" else 1
    return {"5-7": 1, "8-10": 1, "11-13": 2}[band]


def plan_games(questionnaire: dict) -> list[tuple[str, str]]:
    """Core plan: (world, game). Optional second games join the core when the parent flagged that area."""
    focus = focus_worlds(questionnaire)
    plan: list[tuple[str, str]] = []
    for w in WORLDS:
        for g in w["core_games"]:
            plan.append((w["id"], g))
        if w["id"] in focus:
            for g in w["optional_games"]:
                plan.append((w["id"], g))
    # Treasure last: earlier missions warm up the interaction; school tasks come once the child is at ease.
    plan.sort(key=lambda wg: 1 if wg[0] == "treasure" else 0)
    return plan


def optional_games(questionnaire: dict) -> list[tuple[str, str]]:
    core = set(plan_games(questionnaire))
    return [(w["id"], g) for w in WORLDS for g in w["optional_games"] if (w["id"], g) not in core]


def _game_done(game: str, obs: list[dict], focus: set[str], world: str) -> tuple[bool, Decision | None, int]:
    """Returns (done, follow_up_decision, next_difficulty)."""
    mine = [o for o in obs if o["activity_type"] == game]
    if not mine:
        return False, None, 0
    last = mine[-1]
    if last["completion_status"] in NOT_FAILURE:
        return True, None, 0
    if len(mine) >= 2:
        return True, None, 0
    d = int(last["difficulty"])
    maxd = GAME_META[game]["max_difficulty"]
    if is_independent_success(last):
        if world in focus and d < maxd:
            return False, Decision("present", "increase_difficulty", world, game, d + 1, params={"from": d}), d + 1
        return True, None, 0
    # incorrect or assisted → an easier, comparable entry activity (never a conclusion)
    nd = max(1, d - 1)
    return False, Decision("present", "easier_entry" if nd < d else "comparable_observation", world, game, nd,
                           params={"from": d}), nd


def _treasure_next(obs: list[dict], age: int | None, audio_ok: bool) -> Decision | None:
    mine = [o for o in obs if o["world_id"] == "treasure"]
    tried = [o["presentation_format"] for o in mine]
    valid = [o for o in mine if is_valid(o)]
    base_d = start_difficulty("math_task", age)
    if len(mine) >= MAX_TREASURE:
        return None
    if not mine:
        first = "illustration" if age_band(age) == "5-7" else "text"
        return Decision("present", "treasure_entry", "treasure", "math_task", base_d, first)

    def untried(order: list[str]) -> str | None:
        for f in order:
            if f == "audio" and not audio_ok:
                continue
            if f not in tried:
                return f
        return None

    last = mine[-1]
    d = int(last["difficulty"])
    text_obs = [o for o in mine if o["presentation_format"] == "text" and is_valid(o)]
    text_indep = any(is_independent_success(o) for o in text_obs)
    unsuccessful_same_level = [o for o in valid if int(o["difficulty"]) == d and not is_independent_success(o)]

    if len(unsuccessful_same_level) >= 2 and d > 1 and not any((o.get("details") or {}).get("reason_code") == "investigate_prerequisite" for o in mine):
        return Decision("present", "investigate_prerequisite", "treasure", "math_task", d - 1, "manipulation",
                        params={"from": d}, ask_parent=True)

    if text_obs and not text_indep:
        order = ["illustration", "manipulation", "steps", "audio"]
        f = untried(order)
        if f:
            alt_success = [o for o in mine if o["presentation_format"] in ("illustration", "manipulation") and is_independent_success(o)]
            reason = "collect_comparable_evidence" if alt_success else "preserve_objective_change_format"
            return Decision("present", reason, "treasure", "math_task", d, f, params={"after": last["presentation_format"]})
    else:
        order = ["illustration", "audio", "manipulation", "steps"]
        f = untried(order)
        if f:
            return Decision("present", "compare_formats", "treasure", "math_task", d, f, params={"after": last["presentation_format"]})
    # every format tried once: one more comparable written task to check consistency, if helpful
    if len(valid) < 4:
        return Decision("present", "comparable_observation", "treasure", "math_task", d, "text")
    return None


def decide_next(*, obs: list[dict], questionnaire: dict, prefs: dict, age: int | None, active_seconds: int,
                requested: tuple[str, str] | None = None, continue_after_break: bool = False) -> Decision:
    focus = focus_worlds(questionnaire)
    audio_ok = audio_available(questionnaire, prefs)

    # A child-chosen optional mission from the map.
    if requested:
        world, game = requested
        d = start_difficulty(game, age)
        fmt = None
        if game == "math_task":
            nxt = _treasure_next(obs, age, audio_ok)
            if nxt:
                return nxt
            fmt = "text"
        return Decision("present", "child_choice", world, game, d, fmt, optional=True)

    if not continue_after_break and len(obs) >= 3 and all(o["completion_status"] in ("skipped", "not_completed") for o in obs[-3:]):
        return Decision("suggest_break", "several_skips", params={"count": 3})

    for world, game in plan_games(questionnaire):
        if game == "math_task":
            nxt = _treasure_next(obs, age, audio_ok)
            if nxt:
                if active_seconds > CORE_TIME_LIMIT_S:
                    return Decision("offer_stop", "time_budget_reached", params={"minutes": active_seconds // 60})
                return nxt
            continue
        done, follow, _ = _game_done(game, obs, focus, world)
        if done:
            continue
        if follow:
            return follow
        if active_seconds > CORE_TIME_LIMIT_S:
            return Decision("offer_stop", "time_budget_reached", params={"minutes": active_seconds // 60})
        return Decision("present", "core_plan", world, game, start_difficulty(game, age))
    return Decision("complete", "core_complete", params={"optional": [g for _, g in optional_games(questionnaire)]})


def world_progress(obs: list[dict], questionnaire: dict) -> list[dict]:
    plan = plan_games(questionnaire)
    out = []
    for w in WORLDS:
        games = [g for (wid, g) in plan if wid == w["id"]]
        mine = [o for o in obs if o["world_id"] == w["id"]]
        status = "not_started"
        if mine:
            status = "explored" if any(is_valid(o) for o in mine) else "not_assessed"
        out.append({"id": w["id"], "status": status, "activities": len(mine), "core_games": games,
                    "optional_games": [g for g in w["optional_games"] if g not in games]})
    return out


__all__ = ["Decision", "decide_next", "plan_games", "world_progress", "FORMATS", "is_valid", "is_independent_success"]
