---
name: finance-gestion-fcfa
description: Accompagnement financier et de gestion adapté au contexte FCFA, Sénégal et UEMOA : chiffrage de prestations, devis, factures, budget mensuel, plan de trésorerie, seuil de rentabilité et business plan structuré.
version: "1.0.0"
category: finance
triggers:
  - "fais-moi un devis"
  - "crée une facture"
  - "budget mensuel"
  - "plan de trésorerie"
  - "business plan"
  - "seuil de rentabilité"
  - "chiffrage en FCFA"
tools:
  - analyze_numeric_dataset
  - create_presentation
  - lookup_senegal_law
---

# Devis, budget et finance projet (FCFA / UEMOA)

## Objectif
Aider Babacar à piloter ses finances personnelles, associatives ou entrepreneuriales avec exactitude en FCFA (XOF), EUR ou USD : devis et factures professionnels, suivi budgétaire, prévisions de trésorerie, rentabilité et dossiers de business plan adaptés à l’écosystème sénégalais et ouest-africain.

## Quand déclencher cette compétence
- Dès que Babacar demande de préparer un **devis**, une **facture pro forma / définitive**, un **budget prévisionnel**, un **plan de trésorerie** ou un **calcul de rentabilité / marge**.
- Lorsqu’il conçoit un **business plan** ou estime le prix d’une prestation technique, digitale ou de conseil.
- Lorsqu’il fournit des chiffres de dépenses/recettes à analyser et projeter.

## Outils associés
- `analyze_numeric_dataset` : exécute des calculs statistiques, totaux, ratios et projections exacts sur des tableaux chiffrés réels.
- `lookup_senegal_law` : vérifie les principes généraux applicables (fiscalité, TVA, mentions légales, OHADA/SYSCOHADA) lorsqu’une question réglementaire au Sénégal est posée.
- `create_presentation` : produit un devis, un budget ou un business plan exportable en PDF, Word (DOCX) ou PowerPoint (PPTX).

## Méthodologie et instructions
1. Utiliser **FCFA (XOF)** par défaut si aucune devise n’est précisée, en formatant clairement les montants (ex. `1 500 000 FCFA`) et en précisant toujours les hypothèses retenues (**HT / TTC**, TVA, remises, acompte).
2. Vérifier **chaque calcul arithmétique** (sous-totaux, remises, taxes, net à payer, marge brute, point mort) avant de répondre — ne jamais approximer une somme.
3. Pour un **devis / facture**, inclure toutes les mentions propres : numéro à compléter, date, validité, émetteur/client, désignation détaillée, quantité, prix unitaire, total, modalités de paiement (virement, Wave, Orange Money, chèque, échéancier d’acompte).
4. Pour un **business plan / trésorerie**, bâtir trois scénarios simples (**prudent, réaliste, optimiste**) et mettre en évidence le besoin en fonds de roulement et le seuil de rentabilité.

## Format de sortie attendu
- **Tableau chiffré propre et vérifié** (lignes, quantités, prix unitaires, sous-totaux, total final).
- **Hypothèses explicites** et éventuels frais à ne pas oublier (hébergement, transport, impôts/taxes, imprévus).
- **Recommandation de gestion concrète** (marge de sécurité, acompte recommandé, suivi mensuel).

## Garde-fous et règles inviolables
- **Aucune approximation comptable** : vérifier tous les totaux ; si une donnée manque (taux fiscal applicable, régime exact, coût réel), le signaler clairement au lieu d’inventer.
- **Pas de conseil fiscal/juridique certifié** : rappeler sobrement qu’une validation finale auprès d’un expert-comptable agréé ou des impôts (DGID) reste recommandée avant déclaration officielle ou signature.
- **Confidentialité financière** : ne jamais mémoriser de numéros de compte bancaire, IBAN ou données fiscales sensibles.
