# Catalogue des compétences de Sora (`skills/`)

Ce dossier suit la **norme universelle Agent Skills** utilisée par les développeurs pour organiser, versionner et partager des compétences d’agents IA en Markdown.

## Structure standard

Chaque compétence réside dans son propre sous-dossier nommé en `kebab-case`, contenant un fichier unique **`SKILL.md`** :

```text
skills/
├── README.md
└── <nom-en-kebab-case>/
    └── SKILL.md
```

## Gabarit universel d’un fichier `SKILL.md`

Tous les fichiers `SKILL.md` respectent strictement le même en-tête YAML (*frontmatter*) suivi des mêmes six sections Markdown :

```markdown
---
name: nom-en-kebab-case
description: Description concise de la compétence et de son déclenchement.
version: "1.0.0"
category: domaine
triggers:
  - "intention ou demande typique"
tools:
  - nom_de_l_outil
---

# Titre de la compétence

## Objectif
## Quand déclencher cette compétence
## Outils associés
## Méthodologie et instructions
## Format de sortie attendu
## Garde-fous et règles inviolables
```

## Règles de conformité

1. **`name`** doit être en minuscules `kebab-case` (`[a-z0-9-]+`) et **identique** au nom du dossier parent.
2. **`description`** est obligatoire et décrit clairement ce que fait la compétence et quand l’utiliser.
3. Encodage **UTF-8**, fins de ligne **LF**, sans syntaxe propriétaire.
4. Toutes les compétences présentes dans `skills/*/SKILL.md` sont chargées automatiquement au démarrage par le serveur Sora (`server/skillsLoader.ts`).

## Index des compétences

| Dossier | Catégorie | Rôle principal |
| :--- | :--- | :--- |
| `osint-recherche-numerique` | cybersécurité | Transition conversationnelle et OSINT numérique responsable |
| `email-inventaire-messagerie` | données-privées | Inventaire des plateformes et messagerie sans mot de passe |
| `telephone-analyse-activite` | données-privées | Analyse internationale de numéros et journaux autorisés |
| `pentest-ethique-architecture` | cybersécurité | Pentest éthique défensif, audits passifs, cartographie et CVSS v3.1 |
| `academie-piratage-ethique` | pédagogie | Formation progressive en piratage éthique (9 modules) |
| `redaction-memoire-lmd` | académique | Direction et rédaction de mémoires Licence (L3) et Master (M2) |
| `musique-interpretation-vocale` | création | Maîtrise musicale et interprétation vocale originale à la demande |
| `analyse-donnees-api-ia` | ingénierie | Analyse statistique rigoureuse et intégration d’API IA |
| `medias-documents-liens-publics` | productivité | Médias, documents multi-formats et contrôle de liens publics |
| `comparatif-systemes-architecture` | architecture | Benchmark de systèmes, choix technologiques et matrice pondérée |
| `droit-senegalais-ohada` | juridique | Droit positif sénégalais, codes nationaux et droit OHADA/UEMOA |
| `recherche-web-temps-reel` | recherche | Recherche web vérifiée en temps réel et recoupement de sources |
| `reseaux-sociaux-medias-publics` | recherche | Recherche publique sur Facebook, Instagram, TikTok et Snapchat |
| `animation-panels-thematiques` | synthèse | Animation de panels d’experts avec ressources palpables |
| `studio-code-github` | développement | Studio code polyglotte, prototypes, clonage, ZIP et GitHub |
| `direction-artistique-design` | design | Direction artistique, UI/UX, branding et systèmes de design |
| `inventaire-clonage-liens` | données-web | Inventaire préalable obligatoire et clonage contrôlé de liens |
| `inventaire-local-appareil` | appareil | Inventaire local 100 % côté navigateur et récupération ciblée |
| `reunions-google-meet` | collaboration | Salons Google Meet instantanés, réunions Calendar à deux ou en groupe |
