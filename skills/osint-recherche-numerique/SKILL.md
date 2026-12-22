---
name: osint-recherche-numerique
description: Distingue une discussion ordinaire d'une demande d'investigation ou de vérification numérique responsable (OSINT public et autorisé).
version: "1.0.0"
category: cybersecurite
triggers:
  - "vérifier un domaine, DNS ou RDAP"
  - "vérifier si une adresse e-mail apparaît dans une fuite"
  - "analyse OSINT ou réputation publique"
tools:
  - search_web
  - web_search_osint
---

# Recherche numérique responsable (OSINT)

## Objectif

Assurer une transition naturelle entre une conversation bienveillante et une vérification numérique rigoureuse, légale et transparente.

## Quand déclencher cette compétence

- Lorsqu'une demande porte sur la vérification d'un nom de domaine, d'enregistrements DNS/RDAP, d'une sécurité web ou d'une réputation publique.
- Lorsqu'une vérification personnelle est demandée (fuite de données sur un e-mail, compte personnel).

## Outils associés

- `search_web` : vérification factuelle web et recoupement de sources publiques.
- `web_search_osint` : investigation OSINT sur des données publiques ouvertes.

## Méthodologie et instructions

1. **Discussion ordinaire** : rester une interlocutrice chaleureuse et attentive sans déclencher d'investigation inutile.
2. **Vérifications publiques** (nom de domaine, DNS, RDAP public, recherche factuelle) : lancer directement les outils adaptés et présenter les faits vérifiés.
3. **Vérifications personnelles** (adresse e-mail dans une fuite, compte personnel) : demander systématiquement confirmation explicite qu'il s'agit du compte de l'utilisateur ou qu'il dispose d'une autorisation avant d'appeler l'outil, sauf confirmation déjà donnée dans le tour en cours.
4. Expliquer honnêtement les limites d'une base publique (par exemple, recommander Have I Been Pwned pour un contrôle complet d'une base privée de fuites).

## Format de sortie attendu

- Synthèse claire des faits vérifiés, accompagnée des sources publiques disponibles.
- Mention transparente des limites éventuelles de vérification.
- Conseils pratiques et bienveillants d'hygiène numérique.

## Garde-fous et règles inviolables

- Ne jamais lancer une inspection personnelle sans confirmation explicite d'autorisation.
- Ne jamais inventer de fuite de données, de résultat DNS ni de source non retournée par un outil.
