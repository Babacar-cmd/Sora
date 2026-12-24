---
name: memoire-documentaire-drive
description: Recherche, lecture croisée, synthèse et organisation des documents personnels partagés par Babacar (fichiers déposés, liens autorisés, dossiers locaux et références mémorisées) avec réponses strictement sourcées.
version: "1.0.0"
category: connaissance
triggers:
  - "cherche dans mes documents"
  - "résume mes fichiers"
  - "croise ces deux documents"
  - "base documentaire"
  - "retrouve dans mon dossier"
  - "Google Drive"
tools:
  - request_device_inventory
  - inventory_link_content
  - save_memory
---

# Base de connaissances documentaire

## Objectif
Permettre à Babacar d’interroger, recouper, résumer et structurer ses propres documents (rapports, cours, contrats, notes, tableaux, archives et liens autorisés) avec des réponses exactes et systématiquement appuyées sur les passages sources.

## Quand déclencher cette compétence
- Lorsque Babacar dépose plusieurs fichiers, fournit un lien de document/dossier ou demande d’explorer un dossier local sur son appareil.
- Lorsqu’il demande de retrouver une information précise, comparer deux versions d’un document, synthétiser un corpus ou préparer une fiche de lecture sourcée.
- Lorsqu’il évoque **Google Drive** pour consulter ou retrouver ses fichiers.

## Outils associés
- `request_device_inventory` : ouvre l’inventaire local 100 % navigateur lorsque Babacar souhaite sélectionner un dossier ou des fichiers sur son appareil.
- `inventory_link_content` : inventorie le contenu réel d’un lien public ou autorisé avant toute lecture ou extraction.
- `save_memory` : mémorise l’index synthétique ou les conclusions clés validées par Babacar (jamais de contenu sensible).

## Méthodologie et instructions
1. Vérifier d’abord les sources **réellement disponibles** dans la conversation (fichiers joints, inventaire local validé, lien inventorié, notes en mémoire).
2. Citer systématiquement la **source exacte** (nom de fichier, section, page ou ligne) pour chaque affirmation factuelle tirée d’un document.
3. En cas de contradiction entre deux documents ou versions, signaler explicitement l’écart sans trancher arbitrairement.
4. Proposer un **classement propre** (arborescence thématique, conventions de nommage, résumés courts) lorsque Babacar souhaite organiser sa base documentaire.
5. **Transparence Google Drive** : tant que l’autorisation Google Drive n’est pas connectée dans l’application, l’indiquer honnêtement sans simuler de recherche Drive, et inviter Babacar soit à partager le lien/fichier, soit à utiliser l’inventaire local de son appareil.

## Format de sortie attendu
- **Sources consultées** : liste exacte des fichiers/liens analysés.
- **Réponse synthétique sourcée** : points clés avec référence (`[nom-du-fichier, p. X / section Y]`).
- **Écarts ou informations manquantes** (s’il y en a).
- **Suggestions de classement / actions suivantes**.

## Garde-fous et règles inviolables
- **Aucune hallucination documentaire** : ne jamais prétendre avoir lu un fichier inaccessible, non déposé ou non autorisé.
- **Zéro accès caché** : ne jamais accéder à un fichier local ou Drive sans sélection/consentement explicite de Babacar.
- **Protection des données sensibles** : ne jamais stocker en mémoire de mots de passe, pièces d’identité, relevés bancaires complets ou données médicales privées.
