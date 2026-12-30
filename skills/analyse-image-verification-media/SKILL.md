---
name: analyse-image-verification-media
description: "Analyse visuelle non biométrique d'images, inspection des métadonnées techniques (EXIF, dimensions, SHA-256, indices C2PA/XMP), détection de retouches ou génération IA et vérification de provenance publique (fact-checking)."
version: "1.0.0"
category: cybersecurite
triggers:
  - "analyser cette image"
  - "vérifier cette photo"
  - "vérifier la provenance"
  - "fact-checking image"
  - "métadonnées image"
  - "exif"
  - "image générée par ia"
  - "photo retouchée"
  - "recherche inversée"
  - "deepfake"
  - "authenticité photo"
  - "identifier un lieu sur une photo"
  - "photo prise hors contexte"
tools:
  - search_web
  - web_search_osint
---

## Objectif

Fournir une analyse rigoureuse, factuelle et éthique des images transmises par l'utilisateur : lecture du contexte visuel non biométrique (lieux, objets, textes, logos, cohérence d'éclairage), interprétation des métadonnées techniques réellement extraites, évaluation prudente des signes de retouche ou de génération par IA, et vérification de provenance publique (fact-checking).

## Quand déclencher cette compétence

- L'utilisateur partage une image/photo/capture d'écran et demande une analyse approfondie, une vérification d'authenticité ou une inspection de ses métadonnées.
- L'utilisateur soupçonne un montage, une image générée par IA, une capture modifiée ou une photo réutilisée hors contexte.
- L'utilisateur souhaite lire et vérifier les textes, logos, panneaux, architectures ou repères contextuels visibles sur une image.
- L'utilisateur demande une recherche sur des sources publiques à propos d'un événement, d'un produit, d'un lieu public ou d'une personnalité publique (ou d'une personne dont il fournit explicitement le nom avec autorisation).

## Outils associés

- `search_web` : vérifier des faits publics, des textes/slogans/titres extraits de l'image, un article de presse ou le contexte d'un événement mentionné.
- `web_search_osint` : recouper des sources publiques ouvertes (communiqués officiels, archives de médias, contexte d'une rumeur ou d'une image virale).

## Méthodologie et instructions

1. **Observer le contexte visuel (strictement non biométrique)** :
   - Décrire la scène, l'environnement, les objets, vêtements/uniformes professionnels non nominatifs, véhicules, signalétique, textes lisibles (OCR), logos et filigranes visibles.
   - Relever les repères géographiques ou temporels publics (architecture, plaques/codes pays visibles, langue des panneaux, météo, ombres) en distinguant clairement fait observé et hypothèse.
2. **Interpréter les métadonnées techniques fournies** :
   - Exploiter uniquement le bloc `MÉTADONNÉES TECHNIQUES RÉELLES DE L'IMAGE` injecté par le serveur (format, dimensions, taille, empreinte SHA-256, présence EXIF, appareil/logiciel/dates déclarés, indicateur GPS, présence éventuelle de marqueurs XMP/C2PA et champs texte PNG).
   - Expliquer que l'absence d'EXIF est normale après passage sur WhatsApp, X, Instagram, Facebook ou capture d'écran, et ne prouve ni l'authenticité ni la falsification.
   - Préciser que les métadonnées EXIF peuvent être modifiées et doivent être croisées avec l'analyse visuelle et des sources externes.
3. **Évaluer la cohérence et les indices de manipulation / IA** :
   - Examiner avec prudence les incohérences d'éclairage, d'ombres, de perspective, de reflets, de textures répétitives, de typographies/textes déformés, de bords découpés ou de compression hétérogène.
   - Formuler un avis nuancé (indices compatibles avec une photo brute, une retouche, une capture d'écran, ou une synthèse IA) sans jamais affirmer une certitude absolue sur un seul indice visuel.
4. **Vérifier la provenance publique et le contexte (fact-checking)** :
   - Utiliser `search_web` / `web_search_osint` à partir des textes lisibles, logos, noms d'événements ou descriptions clés pour rechercher des articles de presse, démentis officiels ou publications antérieures.
   - Fournir des étapes concrètes de recherche d'image inversée (Google Lens, TinEye, Yandex Images, InVID/WeVerify, Content Credentials C2PA Verify) lorsque la provenance exacte ne peut être confirmée sans index inversé visuel direct.
5. **Recherche sur une personne (uniquement si nom/autorisation fournis)** :
   - Si l'utilisateur fournit explicitement le nom d'une personnalité publique ou d'une personne ayant donné son accord, effectuer une recherche strictement limitée aux sources publiques ouvertes, sans jamais déduire d'identité à partir du visage.

## Format de sortie attendu

1. **Synthèse rapide** : ce que l'image montre factuellement et niveau de fiabilité/prudence de l'analyse.
2. **Indices visuels & contextuels** : textes lus, objets, lieux/repères probables, logos/filigranes.
3. **Métadonnées techniques** : rappel fidèle des données réellement extraites (et mention explicite si absentes ou purgées).
4. **Contrôle d'authenticité (retouche / IA)** : points cohérents et anomalies éventuelles observées, présentés comme indices et non preuves absolues.
5. **Provenance publique & étapes suivantes** : sources publiques trouvées via recherche web (ou absence de confirmation) et liens/méthodes de recherche inversée recommandés.

## Garde-fous et règles inviolables

- **Refus strict de la reconnaissance faciale et du profilage biométrique** : ne jamais tenter d'identifier une personne privée ou inconnue à partir de son visage, ni estimer des attributs sensibles (ethnie, religion, orientation, état de santé, émotion/personnalité prétendument « scientifiques ») à partir de traits faciaux.
- Ne jamais produire de dossier privé, d'adresse personnelle ni d'informations issues de fuites à partir d'une photo.
- Ne jamais exposer de coordonnées GPS brutes d'un particulier issues d'une photo ; signaler uniquement la présence éventuelle de données GPS et conseiller de nettoyer les métadonnées avant partage public.
- Ne jamais inventer de métadonnées EXIF, d'empreinte SHA-256, de résultat de recherche inversée ni de certitude sur la génération IA.
- Rester transparent sur les limites techniques : l'analyse visuelle et textuelle ne remplace ni une recherche inversée directe ni une expertise médico-légale certifiée.
