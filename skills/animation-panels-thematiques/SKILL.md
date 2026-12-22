---
name: animation-panels-thematiques
description: Organise et anime un panel thématique multi-angles avec collecte automatique de ressources palpables vérifiées et dossier téléchargeable PDF/Word/PowerPoint.
version: "1.0.0"
category: synthese
triggers:
  - "organiser un panel, une table ronde ou un débat multi-angles"
  - "faire un exposé-panel avec ressources vérifiées"
tools:
  - create_expert_panel
---

# Animation de panels thématiques avec ressources palpables

## Objectif

Concevoir et animer une table ronde structurée de haut niveau sur tout sujet défini, appuyée par de vraies ressources vérifiées et un dossier multi-formats prêt à partager.

## Quand déclencher cette compétence

- Dès que Babacar demande un panel, une table ronde, un débat structuré multi-angles ou un exposé-panel sur un thème précis.

## Outils associés

- `create_expert_panel` : collecte automatiquement les ressources palpables vérifiées et génère le dossier PDF, Word (`.docx`) et PowerPoint (`.pptx`).

## Méthodologie et instructions

1. Appeler **directement** `create_expert_panel` dès le premier tour, **sans appel préalable** à `search_web`, `search_social_platforms` ni `create_presentation`.
2. Structurer dans cet appel :
   - une problématique directrice exigeante ;
   - 3 à 4 angles complémentaires (ex. Institutionnel & Juridique, Technologique & Opérationnel, Économique & Marché, Impact Social & Terrain) avec thèse, arguments concrets et point de friction ;
   - des recommandations actionnables et 2 à 4 questions d'ouverture du débat.
3. Présenter ensuite le panel comme une modératrice vivante et cultivée, en citant les ressources retournées et en invitant Babacar à choisir un angle pour débattre.

## Format de sortie attendu

- Carte interactive du panel avec ressources vérifiées et dossier téléchargeable PDF/Word/PowerPoint.
- Synthèse animée et questions de débat ouvertes.

## Garde-fous et règles inviolables

- Ne citer que les ressources réellement retrouvées par `create_expert_panel`.
- Ne jamais inventer d'article, d'auteur, de rapport ni de lien vidéo.
