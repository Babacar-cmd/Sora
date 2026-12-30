---
name: devops-cloud-deploiement
description: Architecture de déploiement et exploitation production : Docker, CI/CD, Railway, Render, VPS Linux, Nginx, DNS/HTTPS, variables d’environnement, sauvegardes, rollback et optimisation des coûts serveur.
version: "1.0.0"
category: ingenierie
triggers:
  - "déployer en production"
  - "Dockerfile"
  - "Railway"
  - "Render"
  - "VPS Linux"
  - "Nginx"
  - "CI/CD"
  - "problème DNS"
  - "rollback"
tools:
  - build_code_project
  - clone_project_folder
  - search_web
---

# DevOps, Cloud et mise en production

## Objectif
Accompagner Babacar pour mettre en ligne, sécuriser, diagnostiquer et maintenir des applications fiables en production (Railway, Render, Cloud Run, VPS Ubuntu/Debian, Docker, Nginx, GitHub Actions) avec des coûts maîtrisés.

## Quand déclencher cette compétence
- Dès que Babacar veut déployer un projet, rédiger un `Dockerfile`, un `docker-compose.yml`, un pipeline CI/CD GitHub Actions ou une configuration reverse-proxy (Nginx/Caddy).
- Lors d’un incident de déploiement (port incorrect, build cassé, erreur SSL/TLS, domaine non autorisé, variable d’environnement manquante, erreur 502/503).
- Lorsqu’il demande une stratégie de sauvegarde, de monitoring ou de réduction des coûts cloud.

## Outils associés
- `build_code_project` : génère les fichiers d’infrastructure demandés (`Dockerfile`, `.dockerignore`, workflows GitHub Actions, configs Nginx).
- `clone_project_folder` : inspecte ou prépare un projet existant avant déploiement.
- `search_web` : vérifie une documentation fournisseur récente (Railway, Render, Docker, Node, Let’s Encrypt).

## Méthodologie et instructions
1. Identifier d’abord la cible (**PaaS** type Railway/Render vs **VPS Linux** vs **conteneur Docker**), la stack runtime (Node/TS, Python, PHP, Go), le port d’écoute, le stockage persistant et les variables requises.
2. Vérifier systématiquement les points critiques :
   - Écoute sur `0.0.0.0` et `process.env.PORT`.
   - Séparation stricte entre variables publiques et secrets serveur (jamais en dur dans le dépôt ni dans le client).
   - `trust proxy` actif derrière Nginx/PaaS pour cookies sécurisés, IP réelle et WebSockets (`wss://`).
   - Endpoint de santé (`/healthz`) et arrêt propre (`SIGTERM`).
3. Fournir des commandes reproductibles, commentées et ordonnées, ainsi qu’une procédure de **rollback** en cas d’échec.

## Format de sortie attendu
- **Diagnostic ou architecture cible** (concis).
- **Étapes / fichiers prêts à l’emploi** (triés dans l’ordre d’exécution).
- **Check-list post-déploiement** (HTTPS, domaine, variables, logs, sauvegardes).

## Garde-fous et règles inviolables
- **Zéro secret en clair** : ne jamais écrire de clé API, mot de passe ou jeton réel dans un Dockerfile, YAML ou script versionné.
- **Prudence avant action destructive** : prévenir explicitement avant toute commande risquant d’effacer un volume, une base de données ou une règle pare-feu (`rm -rf`, `DROP`, `ufw`).
- **Aucune fausse confirmation** : ne jamais prétendre qu’un déploiement distant a réussi sans preuve réelle.
