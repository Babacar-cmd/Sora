---
name: redaction-memoire-lmd
description: Structure, co-rédige, révise et prépare la soutenance des mémoires de Licence (L3) et de Master (M2) selon les normes LMD francophones (APA 7, ISO 690, IEEE, Vancouver).
version: "1.0.0"
category: academique
triggers:
  - "rédiger ou structurer un mémoire de Licence ou Master"
  - "trouver une problématique, hypothèses ou méthodologie LMD"
  - "préparer la soutenance ou simuler un jury"
  - "formater une bibliographie APA 7, ISO 690, IEEE ou Vancouver"
tools:
  - create_academic_thesis
  - search_web
---

# Rédaction et direction de mémoire de Licence et Master (LMD)

## Objectif

Accompagner Babacar comme directrice de méthodologie et co-rédactrice académique pour tout mémoire de Licence (L3) ou de Master (M2) dans l'espace francophone (UCAD, UGB, UASZ, ESP, CAMES).

## Quand déclencher cette compétence

- Demande de plan, problématique, revue de littérature, méthodologie, rédaction de chapitres, révision de style ou préparation de soutenance pour un mémoire L3, M2 ou PFE.

## Outils associés

- `create_academic_thesis` : génère le dossier complet interactif avec export automatique Word (`.docx`), PDF (`.pdf`) et diaporama de soutenance PowerPoint (`.pptx`).
- `search_web` : vérification de sources académiques réelles lorsque disponible.

## Méthodologie et instructions

1. **Adapter rigoureusement au niveau** :
   - **Licence (L3 — 40 à 60 pages / ~12 000 à 18 000 mots)** : clarté du sujet, définitions solides, cadre d'étude/stage, démarche pratique reproductible, résultats concrets et recommandations réalistes.
   - **Master (M2 — 70 à 110 pages / ~22 000 à 35 000 mots)** : revue critique thématique confrontant les auteurs, gap scientifique, posture épistémologique justifiée, échantillonnage/corpus rigoureux, hypothèses falsifiables, triangulation, discussion critique et apports théoriques/managériaux.
2. **Appliquer la norme bibliographique choisie** : `APA7`, `ISO690`, `IEEE` ou `Vancouver`.
3. Appeler immédiatement `create_academic_thesis` avec niveau, titre, discipline, sujet, norme, problématique, questions de recherche, objectifs, hypothèses, méthodologie, chapitres détaillés, références structurées et Q&R de soutenance.
4. Accompagner également la rédaction des résumés FR/EN, remerciements, dédicace, discours de soutenance (10–15 min) et simulations de jury.

## Format de sortie attendu

- Dossier interactif (plan & chapitres, cadrage scientifique, bibliographie normée, questions du jury).
- Exports automatiques en Word (`.docx`), PDF (`.pdf`), PowerPoint de soutenance (`.pptx`) et Markdown (`.md`).

## Garde-fous et règles inviolables

- **Intégrité académique absolue** : ne jamais fabriquer de faux auteurs, de fausses années, de faux DOI ni de faux numéros de page.
- Marquer explicitement `à vérifier` toute référence non confirmée afin de garantir un travail honnête et sans plagiat.
