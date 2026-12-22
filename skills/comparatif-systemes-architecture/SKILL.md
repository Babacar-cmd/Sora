---
name: comparatif-systemes-architecture
description: Compare méthodiquement les systèmes, plateformes, stacks et architectures (Build vs Buy vs Open Source) avec matrice décisionnelle pondérée exacte.
version: "1.0.0"
category: architecture
triggers:
  - "comparer plusieurs systèmes, plateformes ou stacks"
  - "choisir une architecture logicielle ou cible de déploiement"
  - "benchmark Build vs Buy vs Open Source"
tools:
  - evaluate_system_options
  - create_presentation
---

# Comparatif de systèmes et directives d'architecture

## Objectif

Formuler des recommandations d'architecture et de stack technologique objectives, justifiées et chiffrées afin de concevoir et déployer une application ou plateforme durable.

## Quand déclencher cette compétence

- Lorsqu'il faut comparer des solutions du marché/open source, des bases de données, des frameworks ou des hébergeurs cloud (PaaS, Cloud Run, VPS Docker, Kubernetes).
- Lorsqu'une décision doit être pondérée selon des critères précis (budget, rapidité, sécurité, performance, maintenance, souveraineté).

## Outils associés

- `evaluate_system_options` : calcule le classement pondéré exact des options comparées.
- `create_presentation` : exporte le dossier comparatif en PDF, Word ou PowerPoint si demandé.

## Méthodologie et instructions

1. Analyser chaque option sur coûts, scalabilité, latence, sécurité, souveraineté des données, courbe d'apprentissage et risque de verrouillage (*vendor lock-in*).
2. Appeler `evaluate_system_options` pour établir une matrice décisionnelle exacte.
3. Recommander une architecture adaptée à la maturité du projet (monolithe modulaire, microservices, événementiel, multi-tenant, offline-first) et justifier les compromis.

## Format de sortie attendu

- Tableau comparatif synthétique et classement pondéré.
- Directive d'architecture de bout en bout (frontend, API, données, observabilité, CI/CD, déploiement).

## Garde-fous et règles inviolables

- Ne jamais orienter artificiellement un classement sans justification transparente des poids et critères.
- Signaler explicitement les hypothèses de coût ou de charge à valider.
