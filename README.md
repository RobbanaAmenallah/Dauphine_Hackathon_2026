# Educational Inclusion Platform — Web Application Workstream

An AI-integrated, accessible, bilingual (French / Arabic RTL) educational inclusion web application connecting **parents**, **teachers**, and **children** (via adult-supervised sessions or printed A4 worksheets — no child accounts or personal devices required).

## Quick Start (Local Development)

### 1. Backend (FastAPI + Playwright PDF)
```bash
cd backend
python -m venv .venv
.\.venv\Scripts\activate      # Windows PowerShell
pip install fastapi "uvicorn[standard]" pydantic pydantic-settings supabase httpx python-multipart jinja2 playwright pytest pytest-asyncio respx
python -m playwright install chromium
$env:PYTHONPATH="."
uvicorn app.main:app --reload --port 8000
```
OpenAPI documentation: `http://localhost:8000/docs`

### 2. Frontend (Next.js 16 + TypeScript + Tailwind CSS)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`.

## Connecting Supabase (Cloud or Local)

1. Copy `.env.example` to `.env.local` and `frontend/.env.local` and set:
   - `SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY` (backend only — never expose to the browser)
2. Apply SQL migrations in `supabase/migrations/`:
   - `20261212000001_core_schema.sql`
   - `20261212000002_rls_policies.sql`
   - `supabase/seed.sql`
3. Seed the fictional demo accounts & scenario:
   ```bash
   cd backend
   .\.venv\Scripts\python scripts/seed_demo.py
   ```
> When `SUPABASE_URL` is unset in `ENVIRONMENT=development`, the backend automatically runs with a seeded in-memory development store (`storage: "local_dev_memory"` in `/api/health`) so the full user journey can be demonstrated immediately.

## Connecting the External AI Workstream

Set in `.env.local`:
```env
AI_MODE=live
AI_SERVICE_BASE_URL=http://localhost:8100
AI_SERVICE_API_KEY=...
```
See [docs/api-contracts.md](docs/api-contracts.md) for the exact `v1` schemas and endpoints.

## Running Automated Tests

```bash
# Backend unit + integration + real Chromium PDF tests
cd backend
$env:PYTHONPATH="."
.\.venv\Scripts\pytest -v

# Frontend checks
cd frontend
npm run i18n:check   # FR/AR key parity, no empty/untranslated value, every t("…") key exists, no hardcoded French in JSX
npm run typecheck
npm run lint
npm run build
```

End-to-end tests (Playwright, Chromium) need a running backend + frontend pair. The e2e suite uses
`http://127.0.0.1:3100` (app) and `http://127.0.0.1:8001` (API) by default (`E2E_BASE_URL`, `E2E_API_URL`):

```bash
# terminal 1 — backend on 8001, allowing the e2e origin
cd backend
$env:FRONTEND_ORIGIN="http://127.0.0.1:3100"; .\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8001
# terminal 2 — frontend on 3100, pointed at that backend
cd frontend
$env:NEXT_PUBLIC_API_URL="http://127.0.0.1:8001"; npm run dev -- -p 3100 -H 127.0.0.1
# terminal 3
cd frontend
npm run test:e2e
```

The suite covers the localization scenarios (FR⇄AR switch, persistence, RTL layout, Arabic generation and PDF,
Arabic validation errors, dictionary parity) and the full workflow in French and in Arabic; it also refreshes
the QA screenshots in `docs/screenshots/`.

## Initial educational assessment (« Le monde des découvertes »)

Parent questionnaire → unscored calibration → six illustrated worlds with a deterministic adaptive engine
→ Individual Learning Profile (immutable baseline + evolving current profile) → FR/AR PDF reports
(parent full / teacher summary) → consumed by the homework adaptation engine.

- API: `/api/initial-assessment/*` (`backend/app/api/initial_assessment.py`)
- Engine, activity bank, profile, report: `backend/app/services/assessment/`
- Migration: `supabase/migrations/20261213000002_initial_assessment_v2.sql`
- UI: `/parent/assessment/{childId}/questionnaire`, `/child/assessment/{childId}`, `/parent/assessment/{childId}/results`
- Spec & traceability: [docs/initial-assessment-spec.md](docs/initial-assessment-spec.md)
- Fictional demo: parent `parent.lina@demo.edu.tn` → child « Yasmine (fictive) » (completed assessment, dashboard, PDFs);
  Lina is left un-assessed for a live demo.

## Moteur adaptatif (BKT + règles + Dual RAG)

Backend `backend/app/engine/`, API `/api/adaptive/*`, interface `/teacher/studio` (AI Transparency Studio).
Voir [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) (état réel et limites), [ARCHITECTURE.md](ARCHITECTURE.md), [MODEL_CHOICES.md](MODEL_CHOICES.md),
[RESEARCH_TO_CODE.md](RESEARCH_TO_CODE.md), [SECURITY.md](SECURITY.md), [EVALUATION.md](EVALUATION.md), [DEMO_GUIDE.md](DEMO_GUIDE.md).

## Documentation

- [docs/initial-assessment-spec.md](docs/initial-assessment-spec.md) — Initial assessment: activities, adaptive policy, observation schema, limits, items needing professional review.
- [docs/architecture.md](docs/architecture.md) — System architecture, security, RLS, and PDF pipeline.
- [docs/api-contracts.md](docs/api-contracts.md) — Versioned web ↔ AI contracts and ownership boundaries.
- [docs/demo-guide.md](docs/demo-guide.md) — Hackathon jury walkthrough.
- [docs/localization-and-ux-report.md](docs/localization-and-ux-report.md) — Arabic/RTL localization, UX redesign, accessibility, tests and known limitations.
