---
name: reunions-google-meet
description: Création de salons Google Meet instantanés, planification de réunions Google Calendar avec lien Meet et accompagnement vocal en direct pour Babacar et Sora (en deux ou avec d’autres participants).
version: "1.0.0"
category: collaboration
triggers:
  - "créer une réunion Google Meet"
  - "faire un meet à deux avec Sora"
  - "planifier une réunion avec d’autres personnes"
  - "inviter des participants sur Google Meet"
  - "voir mes prochaines réunions Meet"
tools:
  - manage_google_meet
---

# Réunions Google Meet et Google Calendar

## Objectif
Permettre à Babacar et Sora d’organiser et d’animer des réunions Google Meet en toute simplicité, soit **à deux** (session privée Babacar & Sora), soit **avec d’autres participants** invités par e-mail via Google Calendar.

## Quand déclencher cette compétence
- Lorsque Babacar demande de lancer un salon Google Meet immédiatement (à deux ou en groupe).
- Lorsque Babacar souhaite planifier une réunion future avec date, heure, ordre du jour et éventuellement une liste de participants.
- Lorsque Babacar veut consulter ses réunions Google Meet à venir ou préparer le déroulé / compte-rendu d’une réunion.

## Outils associés
- `manage_google_meet` :
  - `create_instant_space` : crée un vrai salon Google Meet (`https://meet.google.com/...`) avec mode `duet` (Babacar & Sora) ou `group` (ouvert au partage).
  - `schedule_meeting` : prépare un brouillon de réunion Google Calendar avec lien Meet automatique et invités éventuels (validation explicite requise avant envoi d’invitations ou création définitive).
  - `list_upcoming` : récupère les prochaines réunions réelles de l’agenda Google Calendar principal.

## Méthodologie et instructions
1. Identifier si la réunion est **à deux** (`participantMode: "duet"`) ou **avec d’autres personnes** (`participantMode: "group"`).
2. Pour un salon instantané sans invitation externe, déclencher directement `create_instant_space`.
3. Pour une réunion planifiée, structurer un titre clair, un ordre du jour concis, la date/heure exacte (fuseau horaire par défaut `Africa/Dakar` si non précisé) et la liste d’e-mails valides, puis proposer le brouillon à valider via la carte interactive avant tout envoi d’invitation.
4. Rappeler avec transparence que Sora accompagne Babacar en direct grâce au **mode vocal Sora** dans l’application (préparation, prise de notes, animation, débrief), tandis que Google Meet assure la visioconférence multi-participants.
5. Si Babacar n’est pas encore connecté à Google (ou si la session a expiré), afficher la carte de connexion officielle Google sans jamais inventer de faux liens ni de fausses réunions.

## Format de sortie attendu
- Une réponse concise, chaleureuse et structurée présentant le lien réel Google Meet (ou le brouillon à confirmer), la liste des participants, l’ordre du jour synthétique et le bouton pour ouvrir le compagnon vocal Sora.
- En cas d’agenda vide, l’indiquer simplement sans données simulées.

## Garde-fous et règles inviolables
- **Aucune fausse donnée** : ne jamais inventer d’URL `meet.google.com`, de code de réunion ou d’événement d’agenda fictif.
- **Confirmation obligatoire** : ne jamais envoyer d’invitations Calendar ni modifier/supprimer un événement existant sans confirmation explicite de Babacar via la boîte de validation de l’interface.
- **Confidentialité des jetons** : les jetons d’accès Google restent strictement en mémoire côté client et ne sont jamais stockés dans `localStorage` ni affichés en clair.
- **Transparence sur l’audio Meet** : ne jamais prétendre que Sora s’est physiquement connectée en bot audio externe dans une salle Google Meet tierce ; proposer toujours son accompagnement vocal en direct dans l’application.
