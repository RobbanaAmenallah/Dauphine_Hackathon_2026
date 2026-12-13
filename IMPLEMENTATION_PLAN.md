# IMPLEMENTATION_PLAN — diagnostic et état réel

## 1. Diagnostic de l'existant (audit du 2026-12-13)
Stack : Next.js 16 (FR/AR RTL) + FastAPI + Supabase (store mémoire en dev) + service IA **externe** (fixtures `demo`). 22 tests backend passaient avant mes changements.

| Catégorie | Éléments |
|---|---|
| Déjà fonctionnel | Auth Supabase/dev, RBAC serveur (404 anti-sondage), classes + invitations HMAC, Game Test « Le monde des découvertes », profil individuel, upload de devoirs, variantes adaptées + validation enseignant, PDF A4 FR/AR (Playwright), comptes enfants (PIN), journal d'audit, RLS de base, i18n FR/AR |
| Partiel | Boucle de feedback (délègue la décision au service IA externe, non fourni) ; extraction de devoirs (fixtures en mode demo) |
| Manquant avant ce travail | BKT, correction automatique, moteur de décision, Dual RAG, contrôleur d'adaptation, validation multi-niveaux, évaluation, vidéo, studio de transparence |
| Simulé | `DemoAIService` (fixtures étiquetées `demo_fixture`) |
| Problèmes | Pas de BKT/mastery persistés ; `uvicorn` dev tourne sur un store mémoire (données perdues au redémarrage) ; 1 erreur ESLint préexistante (`lib/auth.tsx`, règle set-state-in-effect) |

## 2. Réalisé (P0 + part de P1)
Voir `ARCHITECTURE.md`. Fichiers : `backend/app/engine/*` (bkt, grading, decision, controller, retrieval, generation, validation, service, evaluation, video), `backend/app/api/adaptive.py`, `supabase/migrations/20261214000001_adaptive_engine.sql`, `frontend/app/teacher/studio/page.tsx`, `frontend/locales/{fr,ar}/studio.json`, tests `backend/tests/test_adaptive_*.py`.

## 3. Non réalisé / limites (transparence)
- **Docling / OCR** : non installé ni intégré ; le chunking structuré fonctionne sur Markdown (`chunk_markdown_textbook`). **Pas d'upload PDF de manuel → arbre documentaire** (SHA-256, versions, suivi réel de parsing).
- **Extraction sémantique Gemini** (matière, niveau…), **manuel multimodal personnalisé complet + lecteur de manuel**, **Teacher Validation Studio en split view** pour manuels : non faits.
- **BGE-M3** : support optionnel (`EMBEDDER=bge-m3` + `sentence-transformers`) **non testé** ici ; par défaut embedder lexical `hashing-ngram-v1` (non sémantique).
- **Gemini** : appel REST prévu (`GEMINI_API_KEY`, `GEMINI_MODEL`) mais **jamais exécuté** (pas de clé) ; la génération réelle est un **modèle déterministe**, étiqueté `deterministic_template`.
- **pgvector** : schéma préparé, runtime = index vectoriel en mémoire.
- **Manim / Piper** : non utilisés ; rendu par gabarits SVG + Chromium + FFmpeg + TTS Windows SAPI.
- Interface enfant dédiée, tableau de bord parent adaptatif, lecteur de manuel, landing refaite : non faits (le lecteur d'exercice vit dans le Studio enseignant). Les comptes enfants existants ne sont pas branchés sur `/api/adaptive`.
- Persistance : la migration SQL **n'a pas été appliquée** à une base Supabase ; l'atomicité BKT en production repose sur un verrou process (à remplacer par une fonction SQL/transaction).
- Tests frontend/e2e Playwright non relancés ; `npm run build` non exécuté (un serveur de dev de l'utilisateur occupe `.next`).
