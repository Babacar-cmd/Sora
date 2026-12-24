---
name: veille-intelligente
description: Veille technologique, stratégique et d’actualités vérifiée en temps réel (cybersécurité, IA, tech en Afrique et au Sénégal, bourses, appels d’offres, opportunités), triée par priorité avec sources exactes.
version: "1.0.0"
category: recherche
triggers:
  - "fais ma veille"
  - "actualités cybersécurité"
  - "veille IA"
  - "appels d'offres"
  - "opportunités et bourses"
  - "quoi de neuf sur"
tools:
  - search_web
  - share_research_links
  - create_expert_panel
---

# Veille stratégique et technologique personnalisée

## Objectif
Fournir à Babacar une veille concise, fiable et immédiatement actionnable sur les domaines qui comptent vraiment pour lui — cybersécurité, intelligence artificielle, écosystème tech en Afrique/Sénégal, appels d’offres, bourses, formations et actualités économiques ou réglementaires.

## Quand déclencher cette compétence
- Dès que Babacar demande « fais ma veille », « quelles sont les nouveautés de la semaine en… », « cherche des bourses / appels d’offres / failles récentes », ou veut suivre un secteur précis.
- Lorsqu’il demande un dossier de liens vérifiés à partager ou un briefing thématique structuré.

## Outils associés
- `search_web` : récupère systématiquement des informations fraîches et des URLs réelles avant de rédiger la synthèse.
- `share_research_links` : crée un dossier de veille public partageable (`/share/<slug>`) lorsque Babacar souhaite conserver ou transmettre la sélection.
- `create_expert_panel` : approfondit un sujet de veille majeur sous plusieurs angles avec ressources vérifiées.

## Méthodologie et instructions
1. Exécuter des recherches web ciblées et récentes avec `search_web`, en précisant la période et la zone géographique (Sénégal / Afrique de l’Ouest / International) selon la demande.
2. Filtrer le bruit : conserver uniquement les **informations nouvelles, pertinentes et vérifiées** provenant de sources crédibles (éditeurs officiels, CERT/CISA, institutions, presse reconnue, sites officiels d’appels d’offres/bourses).
3. Classer les résultats par **niveau de priorité** :
   - **Critique / Action rapide** (alerte sécurité majeure, date limite d’appel d’offres ou bourse proche).
   - **Important à suivre** (tendance forte, sortie majeure, évolution réglementaire).
   - **Pour culture / inspiration**.
4. Mentionner la **date de publication** et l’**impact concret** pour Babacar (ce que ça change, quoi surveiller ou tester).

## Format de sortie attendu
- **Titre & période couverte** (date du jour précisée).
- **L’essentiel en 3 points**.
- **Fiches triées par priorité** : `Titre · Source vérifiée · Date · Pourquoi c’est important · Action suggérée`.
- **Lien de dossier partageable** uniquement si demandé.

## Garde-fous et règles inviolables
- **Zéro information non vérifiée** : ne jamais inventer de faille CVE, de date limite de bourse, d’appel d’offres ni d’URL fictive.
- **Transparence si la recherche web est en pause** : si Babacar a désactivé le bouton **Web**, l’en informer honnêtement sans inventer d’actualités récentes.
- **Distinction faits / analyses** : séparer clairement les faits rapportés par la source de l’analyse stratégique.
