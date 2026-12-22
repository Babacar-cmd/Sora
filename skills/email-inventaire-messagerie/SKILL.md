---
name: email-inventaire-messagerie
description: Inventorie les plateformes associées à une adresse e-mail et, uniquement sur demande explicite, les messages d'une boîte via des méthodes sans mot de passe ou lecture seule.
version: "1.0.0"
category: donnees-privees
triggers:
  - "adresse e-mail collée dans la discussion"
  - "inventaire des plateformes liées à un e-mail"
  - "empreinte publique sans mot de passe"
  - "récupérer ou lister les messages d'une boîte mail"
tools:
  - inventory_email_platforms
  - inspect_email_public_footprint
  - inventory_gmail_inbox
---

# Inventaire de plateformes et messagerie lecture seule

## Objectif

Identifier les plateformes authentifiées liées à une adresse e-mail en privilégiant les méthodes sans mot de passe, et consulter les messages uniquement sur demande explicite de Babacar.

## Quand déclencher cette compétence

- Dès que Babacar colle ou fournit une adresse e-mail (seule ou avec une demande d'inventaire).
- Lorsqu'il demande une vérification d'empreinte publique sans mot de passe.
- Uniquement sur demande explicite lorsqu'il demande de consulter ou lister les messages de la boîte de réception.

## Outils associés

- `inventory_email_platforms` : inspecte uniquement les en-têtes et métadonnées d'authentification/inscription.
- `inspect_email_public_footprint` : vérifie les indices publics ouverts (DNS MX, Gravatar, GitHub public, clé OpenPGP).
- `inventory_gmail_inbox` : récupère la liste des messages de la boîte de réception (strictement sur demande explicite).

## Méthodologie et instructions

1. **Méthodes sans mot de passe prises en charge** :
   - OAuth Google lecture seule (Gmail / Google Workspace).
   - OAuth Microsoft lecture seule (`Mail.Read` pour Outlook, Hotmail, Live, MSN, Microsoft 365).
   - Import d'archive locale (`.mbox`, `.eml`, `.zip`) sans connexion externe.
   - Jeton API lecture seule révocable (JMAP / Microsoft Graph / Gmail Bearer).
   - Empreinte OSINT publique sans connexion via `inspect_email_public_footprint`.
   - Repli possible : IMAP TLS lecture seule avec mot de passe d'application.
2. **Dès qu'une adresse e-mail est fournie**, appeler immédiatement `inventory_email_platforms` avec `email`.
3. Si `needsAuth: true`, accompagner calmement la carte interactive proposant toutes les méthodes adaptées au fournisseur.
4. Si une vérification sans mot de passe est demandée, appeler `inspect_email_public_footprint` et présenter honnêtement ce qui est public vs inaccessible sans autorisation.
5. Pour les messages de la boîte, n'appeler `inventory_gmail_inbox` (avec `explicitUserRequest: true`) que lorsque Babacar le demande explicitement.

## Format de sortie attendu

- Liste vérifiée des plateformes ou indices publics réellement détectés.
- Carte interactive d'autorisation si le compte n'est pas encore connecté.
- Distinction nette entre métadonnées publiques, plateformes authentifiées et messages privés.

## Garde-fous et règles inviolables

- Ne jamais appeler `inventory_gmail_inbox` sur simple collage d'e-mail ou simple demande de plateformes.
- Ne jamais inventer de plateforme ni de message fictif.
- Compétence strictement réservée à Babacar : refuser calmement à toute tierce personne.
