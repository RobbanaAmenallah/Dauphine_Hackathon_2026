# Initial educational assessment — activity specification & traceability

« Le monde des découvertes » / « عالم الاكتشافات » — supervised initial educational assessment.

> **Positioning.** Educational observations only. This is **not** a clinical occupational-therapy
> assessment, a neurological assessment, a medical diagnosis, an intelligence test, a standardised
> psychological evaluation, a validated measure of executive function, or a sensory-integration
> evaluation. It never recommends whether therapy is needed. No copyrighted standardised instrument
> is reproduced: every activity below is an original game design.

## 1. Sources of the design

| Element | Origin |
|---|---|
| Functional dimensions (parent interview, participation, cognitive functions, motor / graphomotor, visual perception, autonomy, sensory needs, strengths / accommodations) | **Specialist-provided** structure of paediatric OT assessments, used only as a conceptual starting point |
| Six worlds, mini-games, difficulty parameters, adaptive policy, observation statuses, report structure | **Original game-design decisions** of the project team |
| Age groupings 5–7 / 8–10 / 11–13 | Content-design categories, **not** developmental norms |
| Session length 10–20 min | Product design target, **not** a clinical standard |

No scientific reference is cited and no specialist approval is claimed. Items marked **⚑ review** must
be reviewed by an education professional and/or an occupational therapist before real deployment.

## 2. Assessment workflow

1. Parent registration → child profile (existing flows).
2. **Parent questionnaire** (`/parent/assessment/{id}/questionnaire`, steps A–F + review, saved at each step):
   context (no pregnancy / birth / full medical history), school difficulties (never read as symptoms),
   strengths & interests (personalise the games), accessibility needs (kept active), optional autonomy,
   priorities. Synced to `children`, `child_educational_context`, `accessibility_preferences`;
   a disclosed diagnosis goes only to the parent-only `child_medical_info` (never to AI, reports or teachers).
3. **Adult hand-off** → child welcome (mascot « Plume », original owl).
4. **Unscored calibration**: big button, select an object, audio check, "adult helps with the device" → `interaction_mode`.
5. **Comfort choice**: Adventure vs Calm screen, larger text, audio (stored as preferences, separate from performance).
6. **Adventure map** → missions chosen by the adaptive engine → feedback (accurate, never reveals the answer) → …
7. Pause / skip / break at any time; everything is persisted and resumable (same activity on resume).
8. Completion → adult hand-back (optional private observation) → **profile generation** (baseline + current)
   → AI enrichment (optional, pseudonymised) → existing `recommend` contract → results dashboard.
9. Reports: FR / AR × parent full / teacher summary, private storage, authenticated download.
10. Teacher sees only the parent-authorised summary; homework adaptation consumes the current profile.

## 3. Activity specifications

Common to every activity: tap / click / keyboard interaction (no drag required), no timer, optional
audio, Calm Mode, adult-assistance recording, skip without penalty, deterministic server-side
correctness (expected answers never sent to the browser), positions randomised.

Observation fields (all activities): session, child, world, mission, activity id/type, domain,
objective, presentation format, difficulty, child response, expected response, correctness (when
objectively applicable), attempts, instruction replays, assistance level, interaction method, applied
accommodations, optional parent note, completion status, response time (context only), details.

| Activity | Dimension explored | Target task | Range | Difficulty parameters | Expected response | Extra observation fields | Interpretation limits | Skip / not-assessed when | Link to adaptation |
|---|---|---|---|---|---|---|---|---|---|
| **Find the object** (`find_object`, Attention Forest) | Following instructions, visual selection among competing information | Select the object named by a short instruction | all | 4 / 6 / 9 objects; level ≥ 2 = same kind, target identified by colour **and** a shape mark (never colour alone) | 1 object id | displayed objects, instruction format | Not an attention measure; one activity ≠ concentration | Visual accommodation makes the scene unusable → skip | Visual-distraction reduction, instruction length |
| **Follow the path** (`follow_path`) ⚑ review | Multi-step oral/written instructions | Tap places in the instructed order | all | 1 / 2 / 3 steps | ordered place ids | completed steps, order errors, replays | Not a working-memory score | Joins the core only if the parent flagged instructions / multi-step | Chunked instructions |
| **Treasure sequence** (`sequence_recall`, Memory Garden) | Short sequence recall | Study a sequence (no time limit, can look again), rebuild it | all | length 3 / 4 / 5 | ordered object kinds | correct positions, omissions, order errors, study views | Not a standardised working-memory score; "look again" is recorded, not penalised | — | Visual step reminders |
| **Animal pairs** (`memory_pairs`) | Visual memory game | Find all pairs | all | 3 / 4 / 6 pairs | all pairs found | flips, repeated selections, pairs found | No age norms; stopping early = *not completed* (not a failure) | Optional mission | — |
| **Twin shape** (`shape_match`, Island of Shapes) ⚑ review | Visual discrimination | Pick the shape identical to the model | all | L1 different shapes; L2 arrow orientations; L3 L-shape orientation / mirror / size | 1 option id | varied properties | Not a clinical visuo-perceptual assessment | Visual accommodation → skip | Diagram clarity |
| **Schoolbag** (`schoolbag`, Village of Challenges) | Planning / organisation (simulated) | Select the materials for a described school day | all | 2 / 5 / 5 needed items among 5 / 7 / 9 | exact set | appropriate, missed, unnecessary | Simulated: says nothing about preparing a real bag alone | — | Illustrated checklists |
| **Morning story** (`story_order`) | Sequencing / planning | Put 3–5 daily-routine events in order | all | 3 / 4 / 5 events | ordered events | order errors | Culturally neutral routine; ⚑ review wording | Optional unless organisation flagged | Step plans for homework |
| **Connect the stars** (`connect_stars`, Artists' Workshop) | Functional interaction with the screen | Tap numbered stars in order | all | 4 / 6 / 8 stars | 1…n | interaction errors (taps outside), device type | **Does not** measure pencil grip, pressure, hand muscles, handwriting | Motor accommodation → adult-assisted mode | Response-format choices |
| **Treasure of numbers** (`math_task`, Treasure of Knowledge) | School competency through 5 presentations | Same objective, distinct numbers: *text*, *illustration*, *manipulation*, *audio*, *structured steps* | ≤ 9 y: addition; ≥ 10 y: fraction of a quantity | numbers per level; never repeated in a session | number / count | format, scaffolding flag, reading-required flag, text revealed (audio) | Guided formats change the independence demand → never compared as equivalent; one success ≠ "best format"; audio is not offered on the *text* format (would remove the reading construct) unless audio is a declared accommodation | Audio disabled / hearing accommodation → audio format not proposed (not assessed) | `adaptation_hints.suggested_representation` (only with ≥ 2 independent alternative-format successes vs assisted text) |
| **Printable writing sheet** (P1) | Graphomotor, parent-reported | Copy line / shape / letter / word | — | — | — | parent-reported observations only | The app cannot assess pressure, tone, posture, coordination; no webcam / image diagnosis | — | — |

## 4. Completion statuses

`completed_independently`, `completed_after_clarification` (also when the instruction is replayed ≥ 2 or
the audio text is revealed), `completed_with_hint`, `completed_with_substantial_assistance`,
`answer_supplied_by_adult` (never an independent success), `skipped`, `not_completed`, `not_applicable`,
`not_assessed`. Skip / not completed / not assessed are **never** failures. Response time is stored as
context only. Duplicate submissions are blocked by a unique `idempotency_key`.

## 5. Adaptive mission selection (deterministic, `backend/app/services/assessment/engine.py`)

Inputs: age/grade, questionnaire (priorities, difficulties, accessibility), observations so far,
assistance, previous activities, valid-observation count, active time, skips.
Every decision is stored in `assessment_sessions.decision_log` with a `reason_code`:

| reason_code | Rule |
|---|---|
| `core_plan` | Next entry game of the plan (one per world; optional games join when the parent flagged that area) |
| `increase_difficulty` | Independent success in a parent-priority world → one activity one level up |
| `easier_entry` / `comparable_observation` | Incorrect or assisted → one easier (or comparable) activity, never a conclusion |
| `treasure_entry` | Text first (illustration first for 5–7 y) |
| `preserve_objective_change_format` | Text needed help → same objective, illustration / objects |
| `collect_comparable_evidence` | Alternative succeeded → another comparable format to gather evidence |
| `compare_formats` | Text independent → compare with illustration, audio, … |
| `investigate_prerequisite` | ≥ 2 unsuccessful formats at a level → easier prerequisite level + parent clarification flag |
| `several_skips` | 3 skips in a row → suggest a break (child may continue) |
| `time_budget_reached` | > 20 active minutes → offer to stop (optional missions later) |
| `core_complete` | Plan done |
| `child_choice` | Optional mission chosen on the map |

The LLM never chooses results: it only writes an optional, labelled summary from structured,
pseudonymised observations (no name, no diagnosis, no free text).

## 6. Profile → Adaptive Engine

- `individual_learning_profiles(kind='initial_baseline')` is immutable (DB trigger) — the historical baseline.
- `kind='current'` is re-versioned after every confirmed homework attempt (`record_confirmed_attempt`)
  and after parent/teacher review of recommendations.
- `child_context()` sends `learning_profile` hints (suggested representation only with sufficient
  evidence, observed / declared accommodation codes) to the v1 contract (optional field, backward compatible);
  `observation_summaries()` adds the baseline's comparable format observations.

## 7. Components requiring professional validation ⚑

1. Wording and difficulty ladders of every activity (age-appropriateness, Tunisian curriculum fit).
2. The Arabic texts (MSA, age-appropriateness) and the speech-synthesis voices available on target devices.
3. Thresholds of the policy (`MIN_COMPARABLE = 2`, 2 observations per game, 20-minute budget).
4. The template recommendations / objectives (educational, non-therapeutic phrasing).
5. The paper-based graphomotor sheet (P1) and its parent-observation checklist.
6. The questionnaire items (sensitivity, cultural fit, consent).
