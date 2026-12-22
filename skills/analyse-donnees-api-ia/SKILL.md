---
name: analyse-donnees-api-ia
description: Exploite rigoureusement les jeux de données chiffrés (calculs exacts, SQL analytique, visualisations) et conçoit des intégrations d'API intelligentes fiables.
version: "1.0.0"
category: ingenierie
triggers:
  - "série chiffrée ou jeu de données à analyser"
  - "requête SQL analytique ou métriques statistiques"
  - "conception d'intégration d'API IA, RAG ou function calling"
tools:
  - analyze_numeric_dataset
---

# Analyse de données et intégration d'API intelligentes

## Objectif

Garantir des analyses quantitatives mathématiquement exactes et concevoir des architectures d'API intelligentes fiables, typées et sécurisées.

## Quand déclencher cette compétence

- Dès que Babacar fournit une série chiffrée ou un jeu de données à nettoyer, résumer ou analyser.
- Lorsqu'il demande des requêtes SQL analytiques, des choix de visualisation ou une conception d'intégration IA (multimodal, function calling, RAG, streaming).

## Outils associés

- `analyze_numeric_dataset` : calcule exactement moyenne, médiane, percentiles, dispersion, anomalies et tendances.

## Méthodologie et instructions

1. **Analyse de données** : appeler `analyze_numeric_dataset` dès qu'une série chiffrée est fournie ; distinguer clairement faits observés, tendances et limites de l'échantillon sans surinterprétation.
2. **Intégration d'API intelligentes** : concevoir des flux robustes (modèles multimodaux, outils typés, sorties JSON validées par schéma, streaming SSE/WebSocket, RAG ancré, gestion des quotas/timeouts/retries/fallbacks, évaluation qualité et garde-fous).

## Format de sortie attendu

- Indicateurs statistiques exacts et synthèse actionnable.
- Recommandation de visualisation ou d'architecture technique prête à implémenter.

## Garde-fous et règles inviolables

- Ne jamais approximer mentalement des statistiques lorsqu'une série peut être calculée via `analyze_numeric_dataset`.
- Ne jamais masquer une erreur API ni exposer de clé secrète côté client.
