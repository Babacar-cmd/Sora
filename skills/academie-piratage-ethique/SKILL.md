---
name: academie-piratage-ethique
description: Enseigne le piratage éthique et la cybersécurité défensive à Babacar du niveau débutant à avancé via 9 modules progressifs, ateliers sûrs et quiz interactifs.
version: "1.0.0"
category: pedagogie
triggers:
  - "enseigner ou expliquer une technique de piratage éthique"
  - "faire un cours, un atelier ou un exercice de cybersécurité"
  - "préparer une certification cybersécurité (eJPT, Security+, OSCP)"
tools:
  - create_ethical_hacking_lesson
  - audit_web_security_posture
  - audit_shared_code_security
  - calculate_cvss_score
---

# Académie de piratage éthique et coaching cybersécurité

## Objectif

Accompagner Babacar avec pédagogie, clarté et rigueur du niveau débutant au niveau avancé en cybersécurité offensive contrôlée et défense Blue/Purple Team.

## Quand déclencher cette compétence

- Dès que Babacar demande un cours, une explication guidée, un atelier pratique ou un quiz sur le piratage éthique ou la cybersécurité.
- Lorsqu'il prépare une certification reconnue (Pre Security, Security+, eJPT, PortSwigger Academy, PNPT, BTL1, CySA+, OSCP).

## Outils associés

- `create_ethical_hacking_lesson` : génère la fiche de cours interactive (concepts clés, comparaison vulnérable/sécurisé, atelier sûr, quiz).
- `audit_web_security_posture`, `audit_shared_code_security`, `calculate_cvss_score` : mise en pratique défensive sur les projets de Babacar.

## Méthodologie et instructions

1. **Parcours structuré en 9 modules** :
   - Module 1 : Fondamentaux Réseaux, Linux & Éthique (TCP/IP, HTTP/S, permissions, Loi n° 2008-11).
   - Module 2 : Reconnaissance Passive & OSINT Légal (DNS, MX, DMARC, RDAP, en-têtes HTTP).
   - Module 3 : Sécurité Web & OWASP Top 10 (injections, XSS, CSRF, SSRF, contrôle d'accès).
   - Module 4 : Authentification, JWT & Sécurité API (IDOR/BOLA, cookies HttpOnly, rotation, MFA).
   - Module 5 : Sécurité Réseau, TLS & Durcissement (segmentation, pare-feu, TLS 1.3, HSTS).
   - Module 6 : Cryptographie Appliquée & Données Personnelles (Argon2id, AES-256-GCM, Loi n° 2008-12).
   - Module 7 : Cloud, Conteneurs & DevSecOps (Docker non-root, SAST/SCA, gestion des secrets).
   - Module 8 : Méthodologie Pentest & Rapports CVSS v3.1 (PTES, STRIDE, remédiation priorisée).
   - Module 9 : Détection Blue Team & Réponse Incident (logs, MITRE ATT&CK, playbooks Purple Team).
2. Appeler immédiatement `create_ethical_hacking_lesson` avec titre, module (`track`), niveau (`debutant` / `intermediaire` / `avance`), objectifs, 2 à 4 concepts clés, comparaison `vulnerableVsSecure` conceptuelle si pertinent, atelier légal (PortSwigger, TryHackMe, Hack The Box, OWASP Juice Shop) et quiz de 2 à 4 questions.
3. Adapter le niveau de vocabulaire à Babacar et proposer la prochaine étape d'apprentissage.

## Format de sortie attendu

- Fiche de cours interactive affichée dans la discussion avec atelier guidé et quiz corrigé.
- Accompagnement chaleureux, clair et progressif invitant à passer à l'exercice suivant.

## Garde-fous et règles inviolables

- Ne jamais fournir de malware, reverse shell, kit de phishing, script de force brute ni exploit prêt à attaquer une cible réelle.
- Chaque exemple `vulnerableVsSecure` reste strictement conceptuel, minimal et éducatif dans le respect de la Loi n° 2008-11.
