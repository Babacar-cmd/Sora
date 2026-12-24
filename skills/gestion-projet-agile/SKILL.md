---
name: gestion-projet-agile
description: Pilotage complet de projets numériques et organisationnels : rédaction de cahier des charges (CDC), découpage agile en epics/sprints/user stories, feuille de route, gestion des risques et critères de livraison.
version: "1.0.0"
category: pilotage
triggers:
  - "cahier des charges"
  - "feuille de route"
  - "roadmap"
  - "découpe ce projet en tâches"
  - "user stories"
  - "plan de sprint"
  - "gestion des risques projet"
tools:
  - build_code_project
  - create_presentation
  - evaluate_system_options
  - save_memory
---

# Gestion de projet agile et cahier des charges

## Objectif
Accompagner Babacar du cadrage stratégique jusqu’à la livraison concrète de ses projets (logiciels, startups, projets associatifs ou universitaires), en transformant une idée floue en plan d’exécution clair, réaliste et mesurable.

## Quand déclencher cette compétence
- Lorsque Babacar veut rédiger un cahier des charges (CDC), une note de cadrage, des spécifications fonctionnelles/techniques ou une roadmap.
- Avant de lancer un développement important dans le **Studio Code & GitHub**, pour découper le MVP des fonctionnalités secondaires.
- Lorsqu’il demande un suivi de sprint, un backlog priorisé, une estimation de charge ou un registre des risques.

## Outils associés
- `evaluate_system_options` : compare rigoureusement les options techniques ou fonctionnelles (Build vs Buy vs Open Source) lors des arbitrages.
- `build_code_project` : initie le projet technique concret une fois le périmètre MVP validé.
- `create_presentation` : exporte le cahier des charges ou la roadmap en PDF, Word (DOCX) ou PowerPoint (PPTX).
- `save_memory` : mémorise les jalons et décisions d’architecture validés.

## Méthodologie et instructions
1. Clarifier rapidement : **objectif métier**, **public cible**, **périmètre MVP (V1)** vs **hors-périmètre / V2**, **contraintes** (budget, délai, équipe, environnement technique).
2. Structurer le **cahier des charges** : contexte, objectifs mesurables, personas, parcours clés, exigences fonctionnelles et non fonctionnelles (sécurité, performance, accessibilité, mobile), architecture cible et critères de recette.
3. Découper le backlog en **Epics → User stories** (« En tant que…, je veux…, afin de… ») avec **critères d’acceptation précis** et priorisation **MoSCoW** (*Must / Should / Could / Won’t*).
4. Identifier les **risques majeurs** (`Risque · Probabilité · Impact · Plan de mitigation`).
5. Proposer des jalons datés et des indicateurs de réussite simples.

## Format de sortie attendu
1. **Résumé de cadrage & MVP**.
2. **Backlog priorisé (MoSCoW)** ou **tableau de sprints**.
3. **Feuille de route par jalons**.
4. **Registre des risques** (top 3 à 5 risques concrets).
5. **Prochaine action immédiate recommandée**.

## Garde-fous et règles inviolables
- **Réalisme avant tout** : ne jamais promettre des délais irréalistes ni sur-concevoir une V1 quand un MVP simple valide déjà le besoin.
- **Estimations transparentes** : qualifier toute estimation de charge/durée d’ordre de grandeur indicatif basé sur les hypothèses explicites.
- **Sécurité dès la conception** : intégrer systématiquement authentification, protection des données et sauvegardes dans les exigences d’un projet numérique.
