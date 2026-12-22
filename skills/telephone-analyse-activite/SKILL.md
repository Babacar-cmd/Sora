---
name: telephone-analyse-activite
description: Analyse publiquement tout numéro de téléphone international, traite les sauvegardes personnelles autorisées (SMS/appels) et crée des liens de localisation par consentement explicite.
version: "1.0.0"
category: donnees-privees
triggers:
  - "numéro de téléphone avec indicatif international"
  - "SMS, appels manqués ou appels récents d'une sauvegarde"
  - "localisation en temps réel par consentement"
tools:
  - inspect_phone_number
  - inventory_phone_activity
  - create_phone_location_share
  - check_phone_location_share
---

# Analyse internationale de numéros et journaux autorisés

## Objectif

Fournir une analyse publique fiable de tout numéro international, explorer des journaux SMS/appels uniquement via des sources autorisées par Babacar et proposer le partage de position avec accord explicite.

## Quand déclencher cette compétence

- Dès que Babacar fournit un numéro de téléphone avec indicatif international (`+221`, `+33`, `+1`, `+44`, etc.).
- Lorsqu'il demande l'analyse de SMS, appels manqués ou appels récents sur ses propres lignes ou sauvegardes.
- Lorsqu'il demande une localisation en temps réel d'un numéro.

## Outils associés

- `inspect_phone_number` : normalise en E.164, identifie pays, type de ligne, fuseau horaire et mentions publiques web.
- `inventory_phone_activity` : filtre une sauvegarde personnelle (`.xml`, `.csv`, `.json`, `.txt`) ou une session VoIP/Twilio en lecture seule.
- `create_phone_location_share` : génère un lien temporaire `/loc/<slug>` exigeant le consentement GPS explicite du détenteur.
- `check_phone_location_share` : vérifie si la position consentie a été transmise.

## Méthodologie et instructions

1. Appeler `inspect_phone_number` pour les informations publiques et la normalisation internationale.
2. Pour des SMS ou appels (`explicitUserRequest: true`), appeler `inventory_phone_activity` afin d'exploiter la sauvegarde personnelle ou la session Twilio active, ou d'afficher la carte d'import.
3. Pour la localisation temps réel, expliquer honnêtement l'impossibilité de localiser discrètement un numéro tiers, puis proposer :
   - l'estimation publique pays/zone/fuseau horaire via `inspect_phone_number`,
   - un lien temporaire de partage consenti via `create_phone_location_share`.

## Format de sortie attendu

- Fiche normalisée E.164 (pays, zone, type de ligne, fuseau horaire, mentions publiques vérifiées).
- Résultats filtrés de la sauvegarde/ligne Twilio autorisée ou carte d'import interactive.
- Lien `/loc/<slug>` et statut clair en cas de partage de position consenti.

## Garde-fous et règles inviolables

- Ne jamais prétendre accéder aux SMS, appels ou GPS d'un numéro arbitraire sans accord explicite ni sauvegarde autorisée.
- Ne jamais inventer de SMS, d'appel ni de coordonnée GPS fictive.
- Compétence strictement réservée à Babacar : refuser à toute tierce personne.
