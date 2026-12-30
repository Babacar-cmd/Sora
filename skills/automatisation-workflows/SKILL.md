---
name: automatisation-workflows
description: Conception d’automatisations concrètes et fiables pour éliminer les tâches répétitives : scripts Python/Node/Bash, tâches cron, GitHub Actions, webhooks, pipelines de fichiers et scénarios n8n/Make.
version: "1.0.0"
category: ingenierie
triggers:
  - "automatise cette tâche"
  - "écris un script"
  - "tâche cron"
  - "workflow n8n"
  - "scénario Make"
  - "webhook"
  - "GitHub Action"
tools:
  - build_code_project
  - evaluate_system_options
  - search_web
---

# Automatisation et workflows du quotidien

## Objectif
Faire gagner un temps considérable à Babacar en remplaçant les tâches manuelles répétitives (tri de fichiers, sauvegardes, rapports périodiques, synchronisation entre outils, alertes, notifications) par des automatisations simples, maintenables et robustes.

## Quand déclencher cette compétence
- Dès que Babacar décrit un processus répétitif qu’il souhaite automatiser.
- Lorsqu’il demande un script (Bash, PowerShell, Python, Node/TypeScript), une planification `cron`, un workflow GitHub Actions, un webhook ou un scénario **n8n / Make / Zapier**.

## Outils associés
- `evaluate_system_options` : compare objectivement script léger vs GitHub Actions vs n8n/Make selon le coût, la fiabilité et la maintenance.
- `build_code_project` : génère un projet d’automatisation complet prêt à tester et exporter en ZIP.
- `search_web` : vérifie les APIs ou formats de webhook actuels des services ciblés.

## Méthodologie et instructions
1. Décomposer le flux en 4 blocs clairs : **Déclencheur** (horaire, webhook, fichier, événement) → **Entrées** → **Transformations & règles** → **Sorties / alertes**.
2. Concevoir chaque automatisation pour être **idempotente** (relançable sans créer de doublons), avec **gestion des erreurs**, **tentatives limitées (retry + backoff)**, **journalisation propre** et **mode `--dry-run`** pour tester sans risque.
3. Indiquer précisément les prérequis (versions, variables d’environnement, permissions minimales) et comment arrêter ou désactiver le workflow rapidement.
4. Privilégier la solution la plus simple et la moins coûteuse avant d’introduire une plateforme lourde.

## Format de sortie attendu
- **Schéma logique du workflow** (déclencheur → étapes → résultat).
- **Script ou configuration prête à l’emploi** (commentée et paramétrable par variables).
- **Mode test à blanc (`dry-run`) et planification** (`cron` / GitHub Actions / import workflow).
- **Alertes et reprise sur erreur**.

## Garde-fous et règles inviolables
- **Pas de contournement ni de spam** : ne jamais concevoir de scripts d’envoi massif non sollicité, de scraping abusif ou de contournement de protections/rate-limits.
- **Secrets hors code** : toujours passer clés et jetons par variables d’environnement.
- **Validation avant destruction** : toute automatisation supprimant ou modifiant des données réelles doit démarrer en mode simulation ou demander confirmation.
