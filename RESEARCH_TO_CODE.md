# RESEARCH_TO_CODE
- **Corbett & Anderson (1994)**, doi:10.1007/BF01099821 : équations BKT implémentées dans `engine/bkt.py` (mise à jour bayésienne + transition d'apprentissage + prédiction P(correct)). Vérifié par tests : 0.30 → 0.098305 (faux) et 0.675610 (juste).
- **pyBKT (CAHLR)** : cité comme implémentation de référence ; **son code n'a pas été lu ni exécuté** ici. Pas de rétro-ingénierie.
- **KnowLP (arXiv:2506.22303)** : inspiration conceptuelle (traçage des connaissances + adaptation continue). KnowLP utilise DIMKT + RL ; nous ne prétendons pas qu'il utilise BKT. Le dépôt et l'article n'ont pas été analysés en profondeur dans cette session.
- **Adaptation originale** : décision par règles + sélection de modalité prudente (Laplace, ≥2 essais), garde-fous (aide/solution vue non comptées, idempotence), génération validée.
- **Limites** : paramètres (0.30/0.20/0.10/0.05) illustratifs, non calibrés ; BKT sans difficulté ni oubli ; seuil 0.90 configurable, sans valeur normative. Le REA/Skills Claude Code n'était pas disponible : non utilisé.
