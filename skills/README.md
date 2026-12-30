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
| `participation-reunion-groupe` | collaboration | Écoute discrète en réunion de groupe et prise de parole humaine sur sollicitation |
| `pv-reunion-actions` | collaboration | Procès-verbaux structurés, plan d’actions attribué et brouillon de mail de suivi |
| `assistant-agenda-productivite` | productivité | Briefing matinal, détection de conflits Calendar et priorisation Eisenhower |
| `redaction-courriers-emails` | communication | E-mails professionnels, réponses, relances et courriers officiels francophones/sénégalais |
| `memoire-documentaire-drive` | connaissance | Recherche et synthèse documentaire sourcée (fichiers, liens, inventaire local, Drive) |
| `gestion-projet-agile` | pilotage | Cahier des charges, MVP, user stories, sprints, roadmap et registre des risques |
| `finance-gestion-fcfa` | finance | Devis, factures, budgets, trésorerie et business plan en FCFA / UEMOA |
| `coaching-oratoire-negociation` | pédagogie | Simulations vocales (soutenance, entretien, pitch, négociation) et débriefings |
| `veille-intelligente` | recherche | Veille priorisée en temps réel (cybersécurité, IA, Sénégal/Afrique, bourses, appels d’offres) |
| `traduction-fr-wolof-en` | langues | Traduction naturelle, registres et médiation culturelle FR / Wolof / EN |
| `devops-cloud-deploiement` | ingénierie | Architecture cloud, Docker, CI/CD, Railway/Render/Cloud Run et diagnostic de déploiement |
| `qa-tests-revue-code` | développement | Stratégie de tests, revue de code rigoureuse, détection de bugs et checklists de validation |
| `automatisation-workflows` | ingénierie | Automatisation no-code/low-code, webhooks, API et orchestrations n8n/Make/Zapier |
| `reponse-incident-crise` | cybersécurité | Triage d’incident, confinement défensif, communication de crise et post-mortem |
| `carriere-cv-linkedin` | carrière | Optimisation CV ATS, profil LinkedIn, lettres ciblées et préparation aux entretiens |
| `creation-contenu-linkedin-x` | communication | Stratégie éditoriale, posts LinkedIn, threads X, carrousels et scripts courts |
| `prospection-vente-b2b` | business | Ciblage ICP, séquences de prospection, propositions commerciales et traitement d’objections |
| `tuteur-revisions-examens` | pédagogie | Explications progressives, fiches, quiz/QCM, flashcards et plannings de révision |
| `organisation-evenements-voyage` | logistique | Planification d’événements, webinaires, itinéraires de voyage, budgets et rétroplannings |
| `analyse-image-verification-media` | cybersécurité | Analyse visuelle non biométrique, métadonnées (EXIF, SHA-256, C2PA) et fact-checking d’images |
