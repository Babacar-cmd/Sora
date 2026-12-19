import type {
  EthicalHackingDifficulty,
  EthicalHackingTrack,
} from '../types/sora';

export interface AcademyCurriculumModule {
  id: string;
  order: number;
  track: EthicalHackingTrack;
  title: string;
  subtitle: string;
  difficulty: EthicalHackingDifficulty;
  durationMinutes: number;
  topics: string[];
  certAlignment: string;
  promptTemplate: string;
}

export const ACADEMY_DIFFICULTY_LABELS: Record<EthicalHackingDifficulty, string> = {
  debutant: 'Débutant',
  intermediaire: 'Intermédiaire',
  avance: 'Avancé',
};

export const ETHICAL_HACKING_CURRICULUM: AcademyCurriculumModule[] = [
  {
    id: 'mod-01-fundamentals',
    order: 1,
    track: 'fundamentals',
    title: 'Fondamentaux Réseaux, Linux & Éthique',
    subtitle: 'Comprendre TCP/IP, HTTP, les permissions Linux et le cadre légal (Loi n° 2008-11).',
    difficulty: 'debutant',
    durationMinutes: 25,
    topics: ['Modèle OSI & HTTP/S', 'Permissions & utilisateurs Linux', 'Cadre légal & autorisation écrite'],
    certAlignment: 'Pre Security · Security+',
    promptTemplate:
      'Sora, enseigne-moi le module « Fondamentaux Réseaux, Linux & Éthique » pour débutant : explique TCP/IP, HTTP, les permissions Linux et la Loi n° 2008-11 au Sénégal, avec un exercice de laboratoire sûr et un quiz.',
  },
  {
    id: 'mod-02-recon-osint',
    order: 2,
    track: 'recon_osint',
    title: 'Reconnaissance Passive & OSINT Légal',
    subtitle: 'Cartographier la surface publique exposée sans action intrusive.',
    difficulty: 'debutant',
    durationMinutes: 20,
    topics: ['DNS, MX, DMARC & RDAP', 'En-têtes HTTP de sécurité', 'Google Dorks & empreinte publique'],
    certAlignment: 'eJPT · OWASP WSTG',
    promptTemplate:
      'Sora, fais-moi un cours pratique de reconnaissance passive et OSINT légal (niveau débutant) : DNS, RDAP, DMARC, en-têtes HTTP et limites éthiques, avec un exercice sur mon propre domaine ou domaine de test et un quiz.',
  },
  {
    id: 'mod-03-web-owasp',
    order: 3,
    track: 'web_owasp',
    title: 'Sécurité Web & OWASP Top 10',
    subtitle: 'Identifier les causes racines des injections SQL, XSS, CSRF et SSRF — et les corriger.',
    difficulty: 'intermediaire',
    durationMinutes: 30,
    topics: ['Injections SQL vs requêtes paramétrées', 'XSS & Content-Security-Policy', 'SSRF & validation d’URL'],
    certAlignment: 'PortSwigger · eWPT',
    promptTemplate:
      'Sora, enseigne-moi un cours de piratage éthique sur OWASP Top 10 (injections SQL, XSS et SSRF) avec comparaison code vulnérable vs code sécurisé, atelier légal sur Juice Shop ou PortSwigger et quiz interactif.',
  },
  {
    id: 'mod-04-api-auth',
    order: 4,
    track: 'api_auth',
    title: 'Authentification, JWT & Sécurité API',
    subtitle: 'Maîtriser les risques BOLA/IDOR, les sessions sécurisées et la défense des API REST.',
    difficulty: 'intermediaire',
    durationMinutes: 30,
    topics: ['IDOR / BOLA multi-tenant', 'JWT, refresh tokens & cookies HttpOnly', 'Rate limiting & MFA'],
    certAlignment: 'OWASP API Top 10',
    promptTemplate:
      'Sora, enseigne-moi la sécurité des API et de l’authentification (IDOR/BOLA, JWT, cookies HttpOnly, rate limiting) avec un exemple vulnérable vs corrigé, un exercice défensif et un quiz.',
  },
  {
    id: 'mod-05-network-defense',
    order: 5,
    track: 'network_defense',
    title: 'Sécurité Réseau, TLS & Durcissement',
    subtitle: 'Réduire l’exposition des services, segmenter le réseau et configurer TLS proprement.',
    difficulty: 'intermediaire',
    durationMinutes: 25,
    topics: ['Segmentation & moindre privilège', 'TLS 1.3 & HSTS', 'Audit des ports exposés autorisés'],
    certAlignment: 'Security+ · PNPT',
    promptTemplate:
      'Sora, apprends-moi la sécurité réseau et le durcissement (segmentation, pare-feu, TLS 1.3, HSTS et réduction de surface d’attaque), avec atelier local et quiz.',
  },
  {
    id: 'mod-06-crypto-privacy',
    order: 6,
    track: 'crypto_privacy',
    title: 'Cryptographie Appliquée & Données Personnelles',
    subtitle: 'Protéger mots de passe, clés et données sensibles (Argon2id, AES-GCM, Loi n° 2008-12).',
    difficulty: 'intermediaire',
    durationMinutes: 25,
    topics: ['Argon2id / bcrypt vs hachages rapides', 'AES-256-GCM & rotation de clés', 'Conformité CDP Sénégal'],
    certAlignment: 'ASVS · Security+',
    promptTemplate:
      'Sora, donne-moi un cours de cryptographie appliquée pour le piratage éthique (hachage des mots de passe, AES-256-GCM, gestion des secrets, et Loi n° 2008-12 au Sénégal) avec code avant/après et quiz.',
  },
  {
    id: 'mod-07-cloud-devsecops',
    order: 7,
    track: 'cloud_devsecops',
    title: 'Cloud, Conteneurs & DevSecOps',
    subtitle: 'Intégrer la sécurité dès le code source, les images Docker et le pipeline CI/CD.',
    difficulty: 'avance',
    durationMinutes: 35,
    topics: ['Durcissement Docker & non-root', 'SAST, SCA & scan de secrets', 'Gestion sécurisée des variables d’environnement'],
    certAlignment: 'CKS · DevSecOps',
    promptTemplate:
      'Sora, enseigne-moi la sécurité Cloud et DevSecOps (durcissement Docker, SAST, SCA, prévention des fuites de secrets en CI/CD) avec comparaison vulnérable vs sécurisé, atelier sûr et quiz.',
  },
  {
    id: 'mod-08-pentest-methodology',
    order: 8,
    track: 'pentest_methodology',
    title: 'Méthodologie Pentest & Rapports CVSS v3.1',
    subtitle: 'Conduire un audit autorisé de bout en bout (PTES) et livrer un rapport exploitable.',
    difficulty: 'avance',
    durationMinutes: 30,
    topics: ['Cadrage & lettre d’autorisation', 'Modélisation des menaces STRIDE', 'Notation CVSS v3.1 & plan de remédiation'],
    certAlignment: 'PNPT · OSCP',
    promptTemplate:
      'Sora, apprends-moi la méthodologie professionnelle de pentest éthique (PTES, cadrage légal, STRIDE, notation CVSS v3.1 et rédaction d’un rapport d’audit clair) avec un cas d’école et un quiz.',
  },
  {
    id: 'mod-09-incident-response',
    order: 9,
    track: 'incident_response',
    title: 'Détection Blue Team & Réponse Incident',
    subtitle: 'Lire les journaux, repérer les anomalies et contenir rapidement une compromission.',
    difficulty: 'avance',
    durationMinutes: 30,
    topics: ['Analyse des journaux & corrélation', 'Référentiel MITRE ATT&CK', 'Playbook de confinement & boucle Purple Team'],
    certAlignment: 'BTL1 · CySA+',
    promptTemplate:
      'Sora, enseigne-moi la détection Blue Team et la réponse à incident (analyse de logs, MITRE ATT&CK, playbook en cas de fuite de clé API et boucle Purple Team) avec un exercice guidé et un quiz.',
  },
];

export const LEGAL_TRAINING_PLATFORMS = [
  {
    name: 'PortSwigger Web Security Academy',
    url: 'https://portswigger.net/web-security',
    focus: 'Laboratoires web gratuits (OWASP, API, Auth)',
  },
  {
    name: 'TryHackMe',
    url: 'https://tryhackme.com/',
    focus: 'Parcours guidés débutant à avancé',
  },
  {
    name: 'Hack The Box Academy',
    url: 'https://academy.hackthebox.com/',
    focus: 'Défis pratiques et certifications',
  },
  {
    name: 'OWASP Juice Shop',
    url: 'https://owasp.org/www-project-juice-shop/',
    focus: 'Application volontairement vulnérable en local',
  },
];
