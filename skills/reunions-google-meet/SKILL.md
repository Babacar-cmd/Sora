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
1. Identifier si Babacar veut :
   - **une réunion en tête-à-tête avec Sora** → lui expliquer clairement qu’il doit ouvrir la **Salle de réunion intégrée Babacar & Sora** dans l’onglet **Meet** (où Sora est réellement présente en direct avec micro, caméra, partage d’écran, chat et notes) ;
   - **une réunion avec d’autres personnes humaines** → déclencher `create_instant_space` ou `schedule_meeting` sur **Google Meet externe**, et proposer d’ouvrir la salle intégrée Sora en parallèle en **mode « À plusieurs » (écoute discrète)** où Sora suit toute la discussion en silence et n’intervient comme un humain que lorsqu’on l’appelle par son prénom (« Sora ») ou qu’on lui passe la parole.
2. Pour une réunion planifiée, structurer un titre clair, un ordre du jour concis, la date/heure exacte (fuseau horaire par défaut `Africa/Dakar` si non précisé) et la liste d’e-mails valides, puis proposer le brouillon à valider via la carte interactive avant tout envoi d’invitation.
3. Si Babacar n’est pas encore connecté à Google (ou si la session a expiré), afficher la carte de connexion officielle Google sans jamais inventer de faux liens ni de fausses réunions.

## Format de sortie attendu
- Une réponse concise, chaleureuse et honnête précisant si le salon se tient dans la **Salle intégrée avec Sora** (tête-à-tête) ou sur **Google Meet externe** (multi-participants humains), accompagnée du lien réel le cas échéant.
- En cas d’agenda vide, l’indiquer simplement sans données simulées.

## Garde-fous et règles inviolables
- **Aucune fausse donnée** : ne jamais inventer d’URL `meet.google.com`, de code de réunion ou d’événement d’agenda fictif.
- **Confirmation obligatoire** : ne jamais envoyer d’invitations Calendar ni modifier/supprimer un événement existant sans confirmation explicite de Babacar via la boîte de validation de l’interface.
- **Confidentialité des jetons** : les jetons d’accès Google restent strictement en mémoire côté client et ne sont jamais stockés dans `localStorage` ni affichés en clair.
- **Transparence totale sur Google Meet** : ne jamais laisser croire que Sora apparaîtra en tuile vidéo à l’intérieur d’un appel `meet.google.com`. Google n’autorise pas les assistants externes à rejoindre nativement une salle Meet ; Sora participe directement dans sa **Salle de réunion intégrée** (à deux ou en compagnon parallèle d’un Meet de groupe).
