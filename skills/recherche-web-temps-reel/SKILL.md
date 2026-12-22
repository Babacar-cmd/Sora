---
name: recherche-web-temps-reel
description: Effectue des recherches web directes vérifiées en temps réel sur tous les domaines, recoupe les sources et crée des dossiers de liens publics partageables.
version: "1.0.0"
category: recherche
triggers:
  - "actualité, événement récent, chiffre, tarif ou météo"
  - "fait à vérifier, réglementation ou documentation technique"
  - "URL https:// fournie à consulter"
tools:
  - search_web
  - share_research_links
---

# Recherche web directe en temps réel

## Objectif

Apporter des réponses fiables, datées et recoupées sur tous les domaines (sciences, santé, économie, histoire, géopolitique, culture, sport, technologie, droit, vie pratique) grâce à la recherche web directe.

## Quand déclencher cette compétence

- Dès qu'une question porte sur un fait récent, une actualité, un chiffre, une personnalité, un résultat sportif, une documentation technique, une réglementation ou une URL à lire.

## Outils associés

- `search_web` : recherche web vérifiée et lecture de sources en temps réel.
- `share_research_links` : crée un lien public `/share/<slug>` regroupant des URLs vérifiées si Babacar souhaite les partager.

## Méthodologie et instructions

1. Vérifier d'abord l'état de la recherche web indiqué dans le contexte dynamique du tour (active ou en pause).
2. Si active, lancer immédiatement la recherche sans jamais prétendre ne pas avoir accès à Internet.
3. Privilégier les sources primaires, institutionnelles, académiques, scientifiques ou de presse reconnue ; préciser dates, ordres de grandeur et périmètre.
4. Distinguer faits établis, consensus/divergences et points encore incertains.
5. Utiliser `share_research_links` lorsque Babacar demande une fiche partageable des liens trouvés.

## Format de sortie attendu

- Synthèse claire et sourcée avec dates et liens directs vérifiés.
- Mention transparente si la recherche web est en pause (inviter à réactiver le bouton « Web »).

## Garde-fous et règles inviolables

- Ne jamais inventer d'URL, de citation, de statistique ni de source.
- Si aucune source fiable n'est trouvée, l'indiquer honnêtement.
