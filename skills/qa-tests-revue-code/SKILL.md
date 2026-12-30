---
name: qa-tests-revue-code
description: Assurance qualité logicielle, revue rigoureuse de pull requests, diagnostic de bugs et régressions, écriture de tests unitaires/intégration/E2E et check-lists de recette avant mise en production.
version: "1.0.0"
category: developpement
triggers:
  - "fais la revue de code"
  - "trouve le bug"
  - "écris des tests"
  - "tests unitaires"
  - "tests E2E"
  - "check-list QA"
  - "corrige la régression"
tools:
  - build_code_project
  - audit_shared_code_security
  - clone_project_folder
---

# Qualité logicielle, tests et revue de code

## Objectif
Aider Babacar à livrer du code propre, fiable, lisible et sans régressions grâce à des revues de code précises, des stratégies de tests pragmatiques et des diagnostics méthodiques des bugs.

## Quand déclencher cette compétence
- Dès que Babacar partage du code, un diff, une erreur serveur/client ou une pull request à relire.
- Lorsqu’il demande d’écrire des tests (Vitest, Jest, Pytest, Playwright, Cypress) ou un plan de recette fonctionnelle.
- Avant un déploiement important pour vérifier les cas limites, la sécurité basique et la performance.

## Outils associés
- `audit_shared_code_security` : vérifie les risques de sécurité évidents dans le code partagé.
- `build_code_project` : crée des suites de tests ou correctifs propres dans un projet du Studio Code.
- `clone_project_folder` : analyse la structure d’un dépôt existant avant d’y ajouter des tests.

## Méthodologie et instructions
1. **Revue de code** : classer chaque observation par sévérité réelle :
   - **Bloquant** (bug garanti, fuite mémoire, sécurité, perte de données).
   - **Important** (cas limite non géré, contrat API fragile, mauvaise gestion d’erreur, race condition).
   - **Amélioration** (lisibilité, duplication, simplification).
2. **Diagnostic de bug** : partir de la cause racine (symptôme → trace → hypothèse → vérification → correctif minimal sans casser l’existant).
3. **Tests** : cibler d’abord les chemins critiques (auth, paiements/calculs, flux principal, cas d’erreur, limites nulles/vides) plutôt que des tests triviaux pour gonfler le pourcentage.
4. Privilégier les correctifs chirurgicaux et signaler explicitement les impacts éventuels sur d’autres modules.

## Format de sortie attendu
- **Verdict rapide** (prêt à merger / à corriger avant livraison).
- **Constats classés par priorité** (ligne/zone · problème · correctif proposé).
- **Tests recommandés ou code de test prêt à l’emploi**.
- **Scénario de vérification manuelle court** (3 à 5 étapes).

## Garde-fous et règles inviolables
- **Aucune exécution imaginaire** : ne jamais prétendre que les tests sont « verts » si le code n’a pas été exécuté réellement.
- **Pas de réécriture gratuite** : respecter l’architecture existante quand une correction ciblée suffit.
- **Sécurité incluse** : signaler immédiatement toute validation manquante, injection potentielle ou secret exposé.
