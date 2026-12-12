# System Architecture — Web Workstream

## High-Level Architecture

```mermaid
flowchart LR
  subgraph Client["Next.js 16 Frontend (FR / AR RTL)"]
    LP["Public Landing Page"]
    PW["Parent Workspace"]
    TW["Teacher Workspace"]
    CW["Supervised Child World"]
  end

  subgraph Backend["FastAPI Application Backend"]
    AUTH["Auth & Server-Side AuthZ"]
    API["REST API Routers"]
    PDF["A4 Print & Playwright PDF"]
    ADAPT["Typed AI Adapter (v1)"]
  end

  subgraph Data["Supabase"]
    SBA["Supabase Auth"]
    PG["PostgreSQL + RLS"]
    ST["Private Storage Buckets"]
  end

  subgraph ExternalAI["External AI Workstream"]
    AI["KG + Graph-RAG + Extraction + Generation"]
  end

  Client -->|HTTPS + Bearer JWT| AUTH
  AUTH --> API
  API --> PG
  API --> ST
  API --> PDF
  API --> ADAPT
  Client -.->|Auth Session| SBA
  ADAPT -->|AI_MODE=live| AI
```

## Security & Isolation Guarantees

- **No child accounts**: Only parents and teachers authenticate (via Supabase Auth).
- **Server-side authorization + RLS**: Every API handler checks role and ownership (`app/security/authz.py`) and returns `404` for unauthorized cross-family or cross-classroom IDs.
- **Medical data isolation**: Stored in `child_medical_info` with parent-only RLS; never returned to teachers, never sent to AI, never printed on worksheets.
- **Invitation security**: 8-character random codes stored only as HMAC-SHA256 hashes (`teacher_invitations.token_hash`), single-use, expiring, and revocable at any time by the parent.
- **Idempotency**: Confirmed exercise attempts and assessment responses require an `idempotency_key` unique constraint so duplicate submissions never distort observations.
- **Immutability**: Original assignment items are locked after publication via a PostgreSQL trigger (`protect_locked_items`).
- **Acyclic prerequisites**: Enforced at the database level (`prevent_prerequisite_cycle`) on `PREREQUISITE` edges only, keeping `SIMILAR_TO` separate.

## Printable A4 Materials

- `backend/app/services/pdf_service.py` generates semantic, grayscale-safe HTML + deterministic SVG mathematical diagrams (`fraction_bar`, `fraction_circle`, `objects`, `object_groups`).
- Supports French (LTR) and Arabic (RTL).
- Renders separate student worksheets (without answers or medical info) and adult corrections via headless Chromium (Playwright) to true A4 PDF.
