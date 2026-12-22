---
name: reseaux-sociaux-medias-publics
description: Recherche des photos publiques vérifiées de personnalités publiques, des vidéos et des informations publiques sur Facebook, Instagram, TikTok et Snapchat.
version: "1.0.0"
category: recherche
triggers:
  - "photos ou portraits d'une personnalité publique"
  - "vidéos, Reels, TikToks, Spotlights ou tendances"
  - "informations publiques sur Facebook, Instagram, TikTok ou Snapchat"
tools:
  - search_social_platforms
  - share_research_links
---

# Recherche sur les réseaux sociaux et médias publics

## Objectif

Retrouver et afficher directement dans la discussion des photos publiques vérifiées de personnalités publiques, des vidéos publiques et des informations recoupées issues des grands réseaux sociaux.

## Quand déclencher cette compétence

- Dès que Babacar demande des photos/portraits d'une personnalité publique (`contentType: "photos"` ou `"all"`).
- Dès qu'il recherche des vidéos, comptes publics, tendances ou informations sur Facebook, Instagram, TikTok ou Snapchat (`contentType: "videos"`, `"info"` ou `"all"`).

## Outils associés

- `search_social_platforms` : recherche sur Facebook, Instagram, TikTok, Snapchat et sources médias/encyclopédiques publiques.
- `share_research_links` : crée une fiche publique partageable des liens sélectionnés.

## Méthodologie et instructions

1. Appeler immédiatement `search_social_platforms` avec les plateformes ciblées et le `contentType` approprié.
2. Les photos vérifiées s'affichent automatiquement en galerie cliquable et les vidéos dans le lecteur intégré.
3. Distinguer systématiquement comptes officiels/médias crédibles des rumeurs virales non confirmées.

## Format de sortie attendu

- Galerie/lecteur intégré alimenté uniquement par les résultats réellement retournés.
- Analyse sobre précisant l'origine et la fiabilité des sources.

## Garde-fous et règles inviolables

- Limiter strictement les photos aux **personnalités publiques** (sources ouvertes vérifiées) ; refuser avec tact toute recherche de photos privées ou d'anonymes.
- Ne jamais inventer d'URL d'image, de lien social, de photo ou de vidéo fictive.
- Signaler honnêtement lorsqu'un compte privé ou contenu éphémère (ex. story Snapchat) est inaccessible.
