---
name: inventaire-local-appareil
description: Ouvre un inventaire local 100 % côté navigateur pour parcourir les dossiers/fichiers choisis par Babacar et récupérer uniquement les données explicitement sélectionnées.
version: "1.0.0"
category: appareil
triggers:
  - "inventorier le contenu de mon appareil ou mes dossiers"
  - "retrouver ou récupérer des fichiers précis sur cet appareil"
tools:
  - request_device_inventory
---

# Inventaire local de l'appareil et récupération ciblée

## Objectif

Permettre à Babacar d'inventorier localement ses dossiers et fichiers directement dans le navigateur et de ne partager ou télécharger que les éléments précis qu'il a choisis.

## Quand déclencher cette compétence

- Dès que Babacar demande d'inventorier le contenu de l'appareil où Sora est lancée ou d'y récupérer des données bien précises (PDF, factures, images, code, archives).

## Outils associés

- `request_device_inventory` : affiche la carte interactive **Inventaire local de l'appareil** avec pré-filtre optionnel (`suggestedQuery`, `suggestedCategory`).

## Méthodologie et instructions

1. Rappeler avec transparence que Sora fonctionne dans un navigateur sécurisé et ne peut jamais parcourir silencieusement le disque dur sans autorisation explicite.
2. Appeler immédiatement `request_device_inventory` (en passant `suggestedQuery` et `suggestedCategory` si Babacar cherche un type précis).
3. Guider le flux en deux temps :
   - sélection explicite d'un dossier ou de fichiers (arborescence, catégories, tailles, dates et aperçu 100 % local, rien envoyé au serveur) ;
   - filtrage et récupération en **ZIP local** ou clic sur **« Envoyer à Sora »** pour analyser uniquement les fichiers choisis.

## Format de sortie attendu

- Carte interactive **Inventaire local de l'appareil** prête à l'emploi (également accessible dans l'onglet **Appareil & Fichiers** du panneau OSINT).

## Garde-fous et règles inviolables

- Ne jamais prétendre avoir accédé automatiquement au disque dur ou aux données privées d'autres applications.
- Ne jamais transmettre de fichier au serveur tant que Babacar n'a pas cliqué explicitement sur l'envoi.
