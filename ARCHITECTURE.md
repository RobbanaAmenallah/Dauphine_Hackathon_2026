# ARCHITECTURE

## Architecture globale
```mermaid
flowchart LR
  UI[Next.js FR/AR] -->|Bearer JWT| API[FastAPI]
  API --> AUTHZ[authz serveur]
  API --> ENG[Moteur adaptatif app/engine]
  ENG --> DB[(Supabase / mémoire dev)]
  ENG --> KB1[(KB pédagogique)]
  ENG --> KB2[(KB accessibilité)]
  ENG -.optionnel.-> GEM[Gemini REST]
  ENG --> VID[Vidéo locale: SVG+Chromium+FFmpeg]
```
## Data Architecture
```mermaid
erDiagram
  adaptive_learners ||--o{ adaptive_exercises : has
  adaptive_exercises ||--|| adaptive_exercise_keys : "corrigé isolé"
  adaptive_learners ||--o{ learner_mastery : "BKT (learner,skill)"
  adaptive_learners ||--o{ adaptive_attempts : has
  adaptive_attempts ||--|| adaptation_decisions : explains
```
Quatre notions distinctes : exigences d'accessibilité (`profile.accessibility_requirements`), préférences (`preferred_representations`), performances (`adaptive_attempts`), estimations (`learner_mastery`).
## Security Architecture
```mermaid
flowchart TD
  R[Requête] --> J[JWT vérifié serveur] --> A[resolve_learner: propriétaire ou parent/enseignant du child] -->|sinon 404| H[Handler]
  H --> V[child_view: sans corrigé ni BKT]
  K[(exercise_keys: RLS sans policy)] -.service key seulement.-> H
```
## Dual RAG
```mermaid
flowchart LR
  P[Profil+compétence] --> QB[Query builder gabarits] --> Q1[Requête pédagogique] --> KB1
  QB --> Q2[Requête accessibilité] --> KB2
  KB1 --> F[Context fusion: données non fiables] --> GEN
  KB2 --> F
```
## Module 1 (état réel)
```mermaid
flowchart LR
  MD[Markdown / texte] --> CH[Chunking par structure] --> IDX[Indexation idempotente] --> KB1
  PDF[PDF + Docling] -.non implémenté.-> CH
```
## Module 2 / boucle BKT
```mermaid
flowchart LR
  A[Réponse] --> G[Correction exacte] --> B[BKT] --> S[(learner_mastery)] --> D[Règles] --> PL[Plan] --> RAG --> GE[Génération] --> VA[Validation ≤2 régénérations] --> N[Nouvel exercice] --> A
```
## Génération vidéo
```mermaid
flowchart LR
  SB[Storyboard JSON] --> V[Validation] --> SVG[Gabarits SVG] --> CR[Chromium frames] --> FF[FFmpeg + TTS SAPI] --> MP4[MP4 + SRT]
```
## Déploiement
```mermaid
flowchart LR
  B[Navigateur] --> N[Next.js :3000] --> F[FastAPI :8000] --> S[(Supabase)]
```
