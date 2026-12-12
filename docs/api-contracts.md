# Web ↔ AI Integration Contracts (`v1`)

This document defines the explicit, versioned integration boundary between the **Web Workstream** (this application) and the **External AI Workstream**.

## Ownership Boundary

| Capability | Owner |
|---|---|
| Frontend, adult workspaces, supervised child adventure, print/PDF, auth, RLS, persistence, review & publication gating | **Web Workstream** |
| Knowledge Graph traversal (NetworkX), Graph-enhanced RAG, multimodal document extraction, LLM structured generation, pedagogical/mathematical verification, Performance/Format/Adaptive Decision Policy | **AI Workstream** |

The web application **never** calls an LLM provider directly, **never** holds Gemini/LLM API keys, and **never** silently falls back from `live` mode to `demo` fixtures.

## Configuration

- `AI_MODE=live` → calls `AI_SERVICE_BASE_URL` with header `X-Contract-Version: v1` and optional `Authorization: Bearer $AI_SERVICE_API_KEY`.
- `AI_MODE=demo` → uses explicitly labelled local fixtures (`backend/app/integrations/demo_fixtures.py`). Every response carries `provenance: "demo_fixture"` and is tagged with a visible **"Démonstration (fixture)"** badge in the UI.

## External AI Service Endpoints (Expected by `LiveAIService`)

All request/response models are enforced by Pydantic in `backend/app/integrations/contracts.py`. Malformed responses or unsafe HTML/script markup are rejected at the boundary and surfaced as a retryable `failed` state.

| Logical Operation | Method & Path | Request | Response Model |
|---|---|---|---|
| Health check | `GET /v1/health` | — | `200 OK` |
| Document extraction | `POST /v1/extractions` | `multipart/form-data`: `source`, `correction`, `manual_text`, `manual_correction`, `title_hint` | `ExtractionResult` |
| Personalized exercise generation | `POST /v1/generations` | `GenerationRequest` (`adaptation` / `equivalent_practice` / `progression`) | `AdaptedExercise` |
| Adaptive recommendation | `POST /v1/recommendations` | `RecommendationRequest` (confirmed attempt + history + assessment observations) | `Recommendation` |
| Observation summary | `POST /v1/summaries/observations` | `{ contract_version, child_ref, observations, language }` | `TextSummary` |
| Weekly parent summary | `POST /v1/summaries/weekly` | `{ contract_version, child_ref, facts, language }` | `TextSummary` |
| Answer photo extraction | `POST /v1/answer-extractions` | `multipart/form-data`: `photo`, `expected_format` | `AnswerExtraction` |

## Web Application Backend Endpoints

Full interactive OpenAPI docs are served at `http://localhost:8000/docs`.

- **Profiles & Children**: `GET/PATCH /api/me`, `GET/POST /api/children`, `PATCH /api/children/{id}`, `PUT /api/children/{id}/accessibility`, `GET /api/children/{id}/profile`, `GET /api/children/{id}/weekly-summary`
- **Assessment Adventure**: `POST /api/assessments/sessions`, `GET /api/assessments/sessions/{id}`, `POST /api/assessments/sessions/{id}/pause`, `POST /api/assessments/sessions/{id}/responses`, `POST /api/assessments/sessions/{id}/complete`
- **Classrooms & Invitations**: `POST/GET /api/invitations`, `POST /api/invitations/{id}/revoke`, `POST /api/invitations/redeem`, `POST/GET /api/classrooms`, `GET /api/classrooms/{id}`, `DELETE /api/classrooms/{id}/members/{child_id}`
- **Assignments, Variants & PDFs**: `GET/POST /api/assignments`, `POST /api/assignments/{id}/extract`, `POST /api/assignments/{id}/verify`, `GET /api/assignments/{id}`, `POST /api/assignments/{id}/generate`, `POST /api/assignments/{id}/publish`, `GET/PATCH /api/variants/{id}`, `POST /api/variants/{id}/regenerate`, `POST /api/variants/{id}/approve`, `GET /api/variants/{id}/print`, `GET /api/variants/{id}/pdf`
- **Resources & Knowledge Graph**: `GET /api/resources`, `POST /api/resources/{id}/adapt`, `GET /api/concepts?relationship=PREREQUISITE|SIMILAR_TO`
- **Feedback Loop, Collaboration & Analytics**: `POST /api/attempts`, `POST /api/attempts/extract-photo`, `POST /api/recommendations/{id}/decide`, `GET/POST /api/observations`, `POST /api/observations/summarize`, `GET/POST /api/messages`, `GET /api/notifications`, `GET /api/analytics/parent`, `GET /api/analytics/teacher`

## Privacy & Safety Rules on the Wire

1. `child_ref` is an internal UUID — child names and medical notes are **never** sent to the AI service.
2. `child_view()` strips `expected_answer`, `correction_explanation`, `adaptation_rationale`, and `validation` before serving any child-facing screen.
3. No BKT, DKT, RL, or mastery probability fields exist in any contract.
4. Publication is strictly gated: `POST /api/assignments/{id}/publish` rejects any assignment with zero teacher-approved variants.
