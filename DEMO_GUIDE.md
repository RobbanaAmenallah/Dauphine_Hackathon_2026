# DEMO_GUIDE
1. Backend : `cd backend; $env:PYTHONPATH="."; .venv\Scripts\uvicorn app.main:app --port 8000` ; frontend : `cd frontend; npm run dev`.
2. Se connecter via « Enseignante — Mme Sonia Gharbi » (compte fictif), ouvrir **Studio IA** : le scénario est créé (Adam, Lina, Youssef : fictifs ; calculs réels).
3. Observer les trois représentations du devoir « 7 + 5 = ? ». Adam : saisir **10** → correction, BKT 0.30 → 0.0983, règle R1, nouvelle représentation avec 7 et 5 objets, validation, retrouvailles RAG visibles.
4. Saisir **12** → consolidation avec d'autres données ; répéter : la difficulté n'augmente qu'avec maîtrise ≥ 0.90 et 3 réussites indépendantes.
5. Vidéo : `python backend/scripts/render_demo_video.py` → `docs/demo-video/lesson.mp4` (+ `.srt`).
Le mode démo utilise le vrai pipeline ; rien n'est pré-calculé sauf le seed initial. Le store en dev est en mémoire (réinitialisé au redémarrage).
