# EVALUATION
## Mesuré (par `GET /api/adaptive/evaluation`, test `test_evaluation_*`)
- Latences réelles de la boucle (trace de chaque décision) ; échecs de validation ; Precision@3/Recall@3 de la KB accessibilité sur **3 requêtes annotées par les auteurs** (test fonctionnel, non scientifique) ; Brier/log-loss BKT **uniquement si ≥ 20 observations** sinon `insufficient_data` (prédiction stockée avant la réponse).
## Prévu, non évalué
Faithfulness, couverture, taux d'acceptation enseignant, calibration, ablations A–E, coût API. Aucun score n'est inventé ; les profils sont fictifs : ceci n'est pas une étude d'efficacité pédagogique.
## Tests exécutés
`pytest` backend : 47 passés (22 existants + 25 nouveaux). `npm run i18n:check` et `npm run typecheck` : OK. ESLint : 1 erreur préexistante hors périmètre (`lib/auth.tsx`).
