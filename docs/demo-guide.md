# Hackathon Jury Demonstration Guide

> **Guiding principle:** *"One teacher upload. Multiple accessible learning experiences. Continuous adaptation. Equal educational opportunities."*

## Pre-Seeded Fictional Scenario (Fractions — 4e année primaire)

All seeded accounts use password `DemoPassword2026!` (and one-click buttons are available on `/auth/login` in demo mode):

| Role | Email | Profile |
|---|---|---|
| Teacher | `enseignante@demo.edu.tn` | Mme Sonia Gharbi — Classe `4e Année A — Mathématiques` |
| Parent A | `parent.lina@demo.edu.tn` | Amira Ben Ali — **Lina** (benefits from accessible text + visual diagrams) |
| Parent B | `parent.mehdi@demo.edu.tn` | Karim Trabelsi — **Mehdi** (benefits from step-by-step instructions + reduced distractions) |
| Parent C | `parent.youssef@demo.edu.tn` | Salma Mansouri — **Youssef** (benefits from concrete objects + visual explanations) |

## 5-Minute Live Jury Walkthrough

1. **Public Landing Page (`/`)**
   - Switch between **FR** and **العربية** (instant RTL layout).
   - Show the editorial hero, 4-step journey, and the illustrative before/after fraction example (`3/4 de 12 = 9`).
2. **Supervised Child Learning Adventure (`/auth/login` → Parent of Lina → `Lancer l'aventure de découverte`)**
   - Show the calm handoff, optional companion avatar, 4-island mission map, and one uncluttered mission at a time.
   - Open the **Accessibilité** panel (text scale, spacing, quiet mode, high contrast, reduced motion).
   - Demonstrate **Écouter** (optional audio + transcript, no autoplay), **J'ai besoin d'aide**, **Passer** (not recorded as failure), and **Faire une pause**.
   - Finish to show the neutral celebration and separate **Adult Summary** + confidential **Invitation Code** generator.
3. **Teacher Workspace — One Upload, Three Adapted Versions (`/auth/login` → Mme Sonia Gharbi)**
   - Open **Mes classes** to show enrolled students without any medical diagnosis displayed.
   - Open **Devoirs → Fractions d'une quantité (Démo)** (or click **Créer un devoir** to walk through Upload → Extract → Verify → Generate).
   - Show the **Split-View Comparison**:
     - Left: Original exercise *"Calcule les trois quarts de 12."* (Expected answer: `9`).
     - Right: Switch tabs between **Lina** (fraction bar diagram), **Mehdi** (step-by-step), and **Youssef** (concrete apple groups).
   - Change representation for one child and click **Régénérer**, show validation boundary checks, **Aperçu A4**, and **PDF**.
4. **Parent Homework, Print & Continuous Feedback Loop (`/auth/login` → Parent of Lina → Devoirs)**
   - Open the published homework, click **Commencer avec mon enfant** to show the calm supervised child homework view (no answers exposed), and download the **PDF élève** + **PDF corrigé adulte**.
   - Return to the adult confirmation form:
     - Submit a **failed attempt** (`child_answer = 6`, `is_correct = no`) → Observe `TRY_ALTERNATIVE_FORMAT` recommendation + auto-generated equivalent practice exercise.
     - Submit a second failed attempt with another representation → Observe `PRACTICE_PREREQUISITE` (`division_sharing`) recommendation with supporting observations!
5. **Progress Analytics & Parent-Teacher Collaboration**
   - Open **Progression** to show transparent Recharts counts by representation (no BKT, no mastery %, no fake inclusion score) and **Messages** for bidirectional coordination.
