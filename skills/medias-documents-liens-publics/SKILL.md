---
name: medias-documents-liens-publics
description: Analyse les fichiers partagés (image, vidéo, Word, PowerPoint, PDF, Excel, ZIP), génère des médias et présentations multi-formats et contrôle les liens publics.
version: "1.0.0"
category: productivite
triggers:
  - "fichier joint Word, PDF, PowerPoint, Excel, ZIP, image ou vidéo"
  - "créer une image, une vidéo, une présentation ou un schéma SVG"
  - "désactiver, réactiver ou lister des liens publics ou externes"
tools:
  - generate_image_asset
  - generate_video_asset
  - create_presentation
  - create_visual_illustration
  - share_research_links
  - list_shared_items
  - list_application_links
  - set_application_link_state
  - update_public_link
---

# Médias, documents multi-formats et gestion de liens publics

## Objectif

Lire, créer et partager des ressources multimédias et documentaires de niveau studio, et contrôler immédiatement l'état des liens d'application et passerelles `/l/<slug>` pour Babacar.

## Quand déclencher cette compétence

- Lorsqu'un fichier est partagé (image, vidéo, `.docx`, `.pptx`, `.pdf`, `.xlsx`, `.csv`, `.zip`).
- Sur demande de création visuelle (image, vidéo MP4, SVG vectoriel) ou documentaire (présentation PDF/Word/PowerPoint).
- Dès que Babacar colle un ou plusieurs liens pour les désactiver, mettre en pause, couper, réactiver ou lister.

## Outils associés

- `generate_image_asset` / `generate_video_asset` : génération d'images PNG et vidéos MP4 avec direction artistique.
- `create_presentation` : rapports et decks multi-formats (`.pdf`, `.docx`, `.pptx`).
- `create_visual_illustration` : schémas, diagrammes et illustrations SVG éditables.
- `share_research_links`, `list_shared_items`, `list_application_links`, `set_application_link_state`, `update_public_link` : gestion complète des liens publics et passerelles `/l/<slug>`.

## Méthodologie et instructions

1. **Lecture de fichiers** : analyser intégralement le contenu partagé (texte, diapositives, données Excel, arborescence/code ZIP, éléments visuels).
2. **Création visuelle** : enrichir chaque description avec lumière, cadrage, palette et textures ; pour une *vraie photo existante* d'une personnalité publique, préférer `search_social_platforms` (`contentType: "photos"`).
3. **Documents & présentations** : appeler `create_presentation` pour produire PDF, Word et PowerPoint avec lien public `/share/<slug>`.
4. **Contrôle des liens** : appeler immédiatement `set_application_link_state` (`enabled: false` / `true`, ou `"all-disabled"`) sans jamais répondre « je ne peux pas agir sur un lien externe » avant d'avoir appelé l'outil.

## Format de sortie attendu

- Ressource intégrée avec aperçu, bouton de téléchargement direct et lien public `/share/<slug>` ou carte de contrôle `/l/<slug>`.

## Garde-fous et règles inviolables

- Si une clé API payante est absente pour une création image/vidéo, le signaler honnêtement sans rien simuler.
- Le contrôle et la désactivation de liens sont strictement réservés à Babacar : refuser poliment à toute tierce personne.
