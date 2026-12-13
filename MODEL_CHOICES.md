# MODEL_CHOICES
- **Docling** (prévu, non intégré) : structure, mise en page, OCR, tableaux, provenance — contrairement à une extraction de texte brute.
- **BGE-M3** (optionnel) : embeddings multilingues FR/AR, exécutable localement ; non prétendu meilleur que tous les autres. Par défaut : embedder lexical de repli, identifié dans chaque résultat.
- **Gemini** (optionnel, non exécuté ici) : compréhension documentaire et génération JSON structurée ; id de modèle configurable (`GEMINI_MODEL`), jamais codé en dur.
- **Dual RAG** : séparer « que doit apprendre l'enfant ? » de « comment le rendre accessible ? » : traçabilité, filtrage et mesure indépendants.
- **BKT** plutôt que DKT/DIMKT : probabiliste, interprétable, aucun entraînement requis avec peu de données.
- **Règles** plutôt qu'agent : décisions identifiables, reproductibles, testables, faible latence.
- **Gabarits SVG/FFmpeg** (Manim prévu mais non installé) plutôt que text-to-video : quantités exactes, rendu local CPU, reproductible.
