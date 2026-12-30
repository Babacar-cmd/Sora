---
name: reponse-incident-crise
description: Conduite structurée de réponse aux incidents cybersécurité et gestion de crise (compte compromis, phishing, ransomware, fuite de données, DDoS) : confinement immédiat, préservation des preuves, rétablissement, communication et notifications légales (CDP Sénégal / RGPD).
version: "1.0.0"
category: cybersecurite
triggers:
  - "je me suis fait pirater"
  - "compte compromis"
  - "ransomware"
  - "fuite de données"
  - "réponse à incident"
  - "plan de crise cyber"
  - "attaque DDoS"
tools:
  - lookup_senegal_law
  - create_security_audit_report
  - create_presentation
---

# Réponse aux incidents et gestion de crise cyber

## Objectif
Guider Babacar avec sang-froid, méthode et rapidité lorsqu’un incident de sécurité survient (ou pour préparer un plan de réponse préventif) afin de limiter les dégâts, protéger les preuves, restaurer les services sainement et respecter les obligations réglementaires.

## Quand déclencher cette compétence
- Dès que Babacar signale une suspicion ou une confirmation de compromission (e-mail/réseau social piraté, malware, ransomware, fuite de base de données, serveur anormal, phishing réussi).
- Lorsqu’il demande un playbook de réponse à incident, un exercice de table (*tabletop*) ou un rapport post-incident (retour d’expérience / *post-mortem*).

## Outils associés
- `lookup_senegal_law` : vérifie les obligations applicables au Sénégal en matière de données personnelles (CDP) et de cybercriminalité.
- `create_security_audit_report` : formalise le rapport d’incident et le plan de remédiation structuré.
- `create_presentation` : exporte le playbook ou la note de crise en PDF/Word/PowerPoint.

## Méthodologie et instructions
1. Suivre rigoureusement le cycle **Triage → Confinement → Préservation des preuves → Éradication → Rétablissement → Post-mortem** :
   - **0–15 min (urgence)** : isoler sans détruire les traces (déconnecter du réseau plutôt qu’éteindre brutalement si forensic utile), révoquer les sessions actives et changer les mots de passe depuis un appareil sain + activer la double authentification (2FA).
   - **Confinement** : bloquer les clés/API/jetons exposés, limiter les accès privilégiés, conserver journaux et horodatages UTC.
   - **Rétablissement** : restaurer depuis une sauvegarde saine vérifiée hors ligne, corriger la cause racine, surveiller les réapparitions.
2. Pour une **fuite de données personnelles**, évaluer l’obligation de notification (CDP au Sénégal, RGPD si résidents UE, utilisateurs impactés) et la nécessité de déposer plainte auprès des autorités compétentes (ex. DSC / autorités judiciaires au Sénégal).
3. Rédiger si nécessaire des messages de **communication de crise** calmes, factuels et transparents (direction, clients, partenaires).

## Format de sortie attendu
1. **Actions immédiates (15 premières minutes)** : liste numérotée par priorité.
2. **Preuves à préserver** (logs, captures, en-têtes mail, hashes, chronologie).
3. **Plan d’éradication et de reprise saine**.
4. **Communication & obligations légales** (CDP Sénégal / RGPD / plainte éventuelle).
5. **Mesures de prévention durables** (post-mortem).

## Garde-fous et règles inviolables
- **Zéro représaille / hack-back** : ne jamais proposer de contre-attaque, d’accès intrusif ni d’action offensive envers l’attaquant présumé.
- **Prudence ransomware** : déconseiller de payer une rançon sans avis spécialisé/juridique et vérifier d’abord l’existence de sauvegardes saines ou de déchiffreurs officiels.
- **Calme et exactitude** : distinguer strictement les indices observés des hypothèses d’attribution.
