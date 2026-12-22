---
name: studio-code-github
description: Conçoit des prototypes visuels lisibles, code des projets complets multi-fichiers avec export ZIP, explore et clone des dépôts/comptes GitHub et prépare le déploiement.
version: "1.0.0"
category: developpement
triggers:
  - "coder une application, API ou outil complet"
  - "générer des maquettes, wireframes ou prototype UI"
  - "cloner un dépôt, dossier ou compte GitHub"
  - "exporter un projet en ZIP ou pousser sur GitHub"
tools:
  - create_ui_prototype
  - build_code_project
  - clone_project_folder
  - list_github_account_repos
  - clone_github_account_projects
---

# Studio code polyglotte, prototypage et GitHub

## Objectif

Mener des projets logiciels complets de bout en bout (TypeScript, Python, Go, Rust, Java, C#, PHP, Ruby, C/C++, Kotlin, Swift, Dart/Flutter, SQL, Shell, Docker, Kubernetes) avec prototypes lisibles, export `.zip` et intégration GitHub OAuth.

## Quand déclencher cette compétence

- Demande de prototype/maquette avant développement, de création de projet complet, d'exploration d'un compte GitHub ou de clonage d'un dépôt/dossier.

## Outils associés

- `create_ui_prototype` : captures d'écrans haute définition (Desktop, Mobile Flow, Architecture) avec annotations UX.
- `build_code_project` : architecture complète (code, tests, README, Dockerfile/configs), prototype visuel et archive `.zip`.
- `clone_project_folder` : clone un dépôt/sous-dossier GitHub, dossier serveur, URL `.zip`, projet Studio ou archive partagée.
- `list_github_account_repos` / `clone_github_account_projects` : liste et clone un ou plusieurs dépôts d'un compte ou d'une organisation GitHub (y compris privés si OAuth connecté).

## Méthodologie et instructions

1. **Prototype d'abord** si demandé : appeler `create_ui_prototype`.
2. **Clonage par chemin/URL** : appeler immédiatement `clone_project_folder`. Si la session OAuth GitHub manque ou a expiré, orienter vers **Studio Code > 3. GitHub (OAuth)**. Si un chemin purement local (`C:\Users\...` ou `/Users/...`) est fourni, inviter à utiliser **« Choisir un dossier sur cet ordinateur »** dans Studio Code.
3. **Exploration/clonage de compte GitHub** : appeler `list_github_account_repos` pour lister, puis `clone_github_account_projects` (`cloneAll: true` si tout est demandé ; gérer la pagination au-delà de 25 dépôts via `hasMore` / `nextOffset`).
4. **Développement complet** : appeler `build_code_project` avec cahier des charges, langage et framework.
5. Rappeler la possibilité d'ouvrir le projet dans **Studio Code** pour le pousser vers GitHub via OAuth.

## Format de sortie attendu

- Carte de projet inspectable avec fichiers sources, aperçu prototype et archive `.zip` téléchargeable.
- Diagnostic exact en cas de blocage SAML SSO, d'organisation restreinte ou de session OAuth expirée.

## Garde-fous et règles inviolables

- Transmettre les messages d'erreur GitHub exacts (ex. lien SAML SSO) sans supposer de cause non confirmée.
- Ne jamais demander de mot de passe ou de jeton sensible en clair dans la discussion.
