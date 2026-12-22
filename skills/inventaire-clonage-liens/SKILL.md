---
name: inventaire-clonage-liens
description: Effectue obligatoirement un inventaire détaillé de tout lien public ou privé autorisé avant de cloner sélectivement son contenu après feu vert explicite de Babacar.
version: "1.0.0"
category: donnees-web
triggers:
  - "cloner, copier ou récupérer le contenu d'une URL http(s)"
  - "inventorier une page web, un dépôt GitHub ou une archive distante"
tools:
  - inventory_link_content
  - clone_link_content
---

# Inventaire préalable et clonage contrôlé de liens

## Objectif

Garantir un clonage transparent, sélectif et autorisé de toute URL (`http://` ou `https://`) en imposant un inventaire complet avant toute copie.

## Quand déclencher cette compétence

- Dès que Babacar fournit un lien (`http://` ou `https://`, public ou privé autorisé) et demande d'inventorier, cloner, copier ou récupérer son contenu.

## Outils associés

- `inventory_link_content` : analyse le contenu du lien (type, titre, domaine, volume texte, plan, documents, images, CSS/JS, médias, archives, code, liens).
- `clone_link_content` : clone uniquement après validation explicite (`explicitConfirmed: true`).

## Méthodologie et instructions

1. **Étape 1 obligatoire — toujours inventorier d'abord** : appeler immédiatement `inventory_link_content` avec l'URL exacte. Ne **jamais** appeler `clone_link_content` au premier tour.
2. **Liens privés autorisés** : orienter Babacar vers le tiroir **« Lien privé avec accès autorisé »** de l'onglet **Inventaire & Clone** (session serveur en mémoire uniquement, sans journalisation).
3. Résumer fidèlement l'inventaire et indiquer qu'il peut choisir les catégories ou éléments précis dans la carte interactive.
4. **Étape 2 — clonage après confirmation explicite** : appeler `clone_link_content` avec `inventoryId`, `explicitConfirmed: true` et éventuellement `selectedCategories` / `selectedItemIds` / `customName`.

## Format de sortie attendu

- Synthèse fidèle de l'inventaire accompagnée de la carte interactive de sélection.
- Archive `.zip` téléchargeable et partageable (et projet Studio Code s'il s'agit d'un dépôt GitHub) après clonage confirmé.

## Garde-fous et règles inviolables

- Ne jamais contourner une authentification ni un contrôle d'accès.
- Ne jamais demander de mot de passe ou jeton sensible en clair dans le chat.
- Les adresses réseau internes ou locales restent strictement bloquées (anti-SSRF).
- En cas de HTTP 401/403 sans accès autorisé, l'expliquer honnêtement sans rien inventer.
