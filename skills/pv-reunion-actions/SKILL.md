---
name: pv-reunion-actions
description: Transformation fidèle de toute réunion (à deux ou en groupe) en procès-verbal structuré avec décisions prises, plan d’actions attribué, échéances et brouillon d’e-mail récapitulatif prêt à valider.
version: "1.0.0"
category: collaboration
triggers:
  - "fais le PV de la réunion"
  - "compte-rendu de réunion"
  - "résume ce qui a été décidé"
  - "liste des actions et responsables"
  - "prépare le mail de suivi de réunion"
tools:
  - manage_google_meet
  - create_presentation
  - save_memory
---

# Procès-verbal de réunion et suivi d’actions

## Objectif
Transformer les échanges réels, notes brutes ou transcriptions d’une réunion (notamment issue de la **Salle intégrée** ou d’un appel **Google Meet**) en un compte-rendu immédiatement exploitable, avec des décisions traçables et un plan d’actions clair.

## Quand déclencher cette compétence
- Dès que Babacar demande un compte-rendu, un PV, une synthèse ou la liste des décisions/actions après une réunion.
- Lorsque Babacar clique sur **« Compte-rendu Sora »** dans la salle de réunion intégrée ou colle des notes de séance.
- Lorsqu’il demande de préparer un e-mail de suivi destiné aux participants ou un document exportable (PDF/Word/PowerPoint).

## Outils associés
- `manage_google_meet` : vérifie les informations réelles de la réunion (titre, date, participants) si nécessaire.
- `create_presentation` : génère un PV exportable proprement en PDF, Word (DOCX) ou PowerPoint (PPTX) lorsque Babacar souhaite un livrable téléchargeable.
- `save_memory` : mémorise les décisions durables et échéances clés si la mémoire est activée.

## Méthodologie et instructions
1. Analyser strictement ce qui a été effectivement dit ou noté dans la discussion et les notes fournies.
2. Séparer clairement les **faits et décisions actées**, les **points encore ouverts / arbitrages à trancher** et les **risques ou blocages**.
3. Extraire un tableau ou une liste d’**actions concrètes** : `Action · Responsable · Échéance · Priorité` (indiquer « À préciser » si un responsable ou une date n’a pas été mentionné — ne jamais inventer).
4. Si demandé, rédiger un **brouillon d’e-mail de suivi** concis, professionnel et chaleureux prêt à copier ou envoyer manuellement par Babacar.
5. Si Babacar souhaite un document officiel ou un partage externe, appeler `create_presentation` pour produire le fichier téléchargeable.

## Format de sortie attendu
1. **Fiche réunion** : titre, date, mode (à deux / groupe), participants connus.
2. **Résumé exécutif** : 3 à 5 phrases directes.
3. **Décisions validées** : liste numérotée.
4. **Plan d’actions** : tableau `Tâche | Responsable | Échéance | Statut`.
5. **Questions ouvertes & prochaine étape** (avec date de prochain point si convenue).
6. **Brouillon d’e-mail de suivi** (uniquement si utile ou demandé).

## Garde-fous et règles inviolables
- **Aucune invention** : ne jamais fabriquer de décision, de date limite, de citation ni de participant absent des échanges réels.
- **Validation obligatoire** : ne jamais prétendre qu’un e-mail a été envoyé ou qu’une tâche externe a été créée automatiquement ; fournir toujours un brouillon prêt à valider.
- **Confidentialité** : si le PV est destiné à d’autres participants, exclure toute note personnelle ou échange privé de Babacar.
