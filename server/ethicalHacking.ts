import crypto from 'node:crypto';
import type {
  EthicalHackingCodeComparison,
  EthicalHackingConcept,
  EthicalHackingDifficulty,
  EthicalHackingLabExercise,
  EthicalHackingLesson,
  EthicalHackingQuizQuestion,
  EthicalHackingTrack,
} from '../src/types/sora.ts';

export const TRACK_LABELS: Record<EthicalHackingTrack, string> = {
  fundamentals: 'Fondamentaux Réseaux, Linux & Éthique',
  recon_osint: 'Reconnaissance Passive & OSINT Légal',
  web_owasp: 'Sécurité Web & OWASP Top 10',
  api_auth: 'Authentification, JWT & Sécurité API',
  network_defense: 'Réseau, Pare-feu & Durcissement',
  cloud_devsecops: 'Cloud, Conteneurs & DevSecOps',
  crypto_privacy: 'Cryptographie Appliquée & Vie Privée',
  pentest_methodology: 'Méthodologie Pentest & Rapports CVSS',
  incident_response: 'Détection Blue Team & Réponse Incident',
};

export const DIFFICULTY_LABELS: Record<EthicalHackingDifficulty, string> = {
  debutant: 'Débutant',
  intermediaire: 'Intermédiaire',
  avance: 'Avancé',
};

const DEFAULT_LEGAL_FRAMEWORK =
  'Formation strictement éthique et défensive : toute pratique technique doit être réalisée uniquement sur vos propres environnements locaux isolés ou sur des plateformes d’entraînement autorisées, dans le respect de la Loi n° 2008-11 sur la cybercriminalité (Sénégal) et des conventions internationales.';

const TRACK_DEFAULT_PLATFORMS: Record<
  EthicalHackingTrack,
  Array<{ name: string; url: string }>
> = {
  fundamentals: [
    { name: 'TryHackMe · Pre Security', url: 'https://tryhackme.com/path/outline/presecurity' },
    { name: 'OverTheWire · Bandit', url: 'https://overthewire.org/wargames/bandit/' },
  ],
  recon_osint: [
    { name: 'OWASP WSTG · Information Gathering', url: 'https://owasp.org/www-project-web-security-testing-guide/' },
    { name: 'TryHackMe · Passive Reconnaissance', url: 'https://tryhackme.com/room/passiverecon' },
  ],
  web_owasp: [
    { name: 'PortSwigger Web Security Academy', url: 'https://portswigger.net/web-security' },
    { name: 'OWASP Juice Shop (local)', url: 'https://owasp.org/www-project-juice-shop/' },
  ],
  api_auth: [
    { name: 'OWASP API Security Top 10', url: 'https://owasp.org/API-Security/' },
    { name: 'PortSwigger · API & Authentication', url: 'https://portswigger.net/web-security/api-testing' },
  ],
  network_defense: [
    { name: 'TryHackMe · Jr Penetration Tester', url: 'https://tryhackme.com/path/outline/jrpenetrationtester' },
    { name: 'CIS Benchmarks', url: 'https://www.cisecurity.org/cis-benchmarks' },
  ],
  cloud_devsecops: [
    { name: 'OWASP DevSecOps Guideline', url: 'https://owasp.org/www-project-devsecops-guideline/' },
    { name: 'OWASP Docker Security Cheat Sheet', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Docker_Security_Cheat_Sheet.html' },
  ],
  crypto_privacy: [
    { name: 'OWASP Cryptographic Storage', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html' },
    { name: 'CryptoHack (exercices légaux)', url: 'https://cryptohack.org/' },
  ],
  pentest_methodology: [
    { name: 'PTES Technical Guidelines', url: 'http://www.pentest-standard.org/index.php/PTES_Technical_Guidelines' },
    { name: 'FIRST CVSS v3.1 Calculator', url: 'https://www.first.org/cvss/calculator/3.1' },
  ],
  incident_response: [
    { name: 'MITRE ATT&CK Framework', url: 'https://attack.mitre.org/' },
    { name: 'CyberDefenders (Blue Team)', url: 'https://cyberdefenders.org/' },
  ],
};

const TRACK_DEFAULT_NEXT_TOPICS: Record<EthicalHackingTrack, string[]> = {
  fundamentals: [
    'Reconnaissance passive DNS, HTTP et en-têtes de sécurité',
    'Introduction à OWASP Top 10 et aux injections SQL',
    'Permissions Linux et principe du moindre privilège',
  ],
  recon_osint: [
    'Audit passif des en-têtes HTTP (HSTS, CSP, Cookies)',
    'Cartographie d’une surface d’attaque web autorisée',
    'Modélisation des menaces avec la méthode STRIDE',
  ],
  web_owasp: [
    'Contrôle d’accès cassé (IDOR / BOLA) et correction RBAC',
    'Protection XSS, CSP stricte et encodage contextuel',
    'Sécurité CSRF, SSRF et validation d’URL sortantes',
  ],
  api_auth: [
    'Sécuriser JWT, rotation de refresh tokens et cookies HttpOnly',
    'Rate limiting, anti-force brute et MFA sans mot de passe',
    'Prévenir BOLA/IDOR sur une API REST multi-utilisateurs',
  ],
  network_defense: [
    'Segmentation réseau, pare-feu et exposition minimale des ports',
    'Configuration TLS moderne et vérification des certificats',
    'Analyser ses journaux d’accès pour détecter les anomalies',
  ],
  cloud_devsecops: [
    'Durcir un Dockerfile et éviter l’utilisateur root',
    'Gestion des secrets en CI/CD et détection automatique',
    'Analyse statique (SAST) et audit des dépendances (SCA)',
  ],
  crypto_privacy: [
    'Hachage sécurisé des mots de passe (Argon2id vs SHA-256)',
    'Chiffrement authentifié AES-256-GCM et gestion des clés',
    'Protection des données personnelles (Loi n° 2008-12 Sénégal)',
  ],
  pentest_methodology: [
    'Rédiger un rapport d’audit clair avec scoring CVSS v3.1',
    'Cadrage juridique et lettre d’autorisation avant audit',
    'Prioriser un plan de remédiation par risque métier',
  ],
  incident_response: [
    'Détecter les tentatives suspectes dans les logs serveur',
    'Playbook de confinement lors d’une fuite de clé API',
    'Mise en œuvre de la boucle Purple Team (test → détection → correction)',
  ],
};

function sanitizeTrack(raw: unknown): EthicalHackingTrack {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (value in TRACK_LABELS) {
    return value as EthicalHackingTrack;
  }
  if (/osint|recon|dns|rdap/.test(value)) return 'recon_osint';
  if (/owasp|sql|xss|csrf|ssrf|web/.test(value)) return 'web_owasp';
  if (/api|jwt|auth|oauth|session|bola|idor/.test(value)) return 'api_auth';
  if (/net|reseau|réseau|tls|port|firewall|pare-feu/.test(value)) return 'network_defense';
  if (/cloud|docker|ci|cd|devsecops|secret|k8s/.test(value)) return 'cloud_devsecops';
  if (/crypto|hash|argon|aes|chiffre|rgpd|cdp/.test(value)) return 'crypto_privacy';
  if (/pentest|cvss|rapport|ptes|method|méthod/.test(value)) return 'pentest_methodology';
  if (/blue|incident|log|soc|mitre|detect/.test(value)) return 'incident_response';
  return 'fundamentals';
}

function sanitizeDifficulty(raw: unknown): EthicalHackingDifficulty {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (value.startsWith('inter')) return 'intermediaire';
  if (value.startsWith('avan')) return 'avance';
  return 'debutant';
}

function toSafeText(value: unknown, fallback = '', maxLen = 1200): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.trim();
  if (!cleaned) return fallback;
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
}

function toSafeUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function slugifyTitle(title: string): string {
  return (
    title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'lecon-ethique'
  );
}

export interface RawEthicalHackingLessonInput {
  title?: unknown;
  track?: unknown;
  difficulty?: unknown;
  durationMinutes?: unknown;
  summary?: unknown;
  learningObjectives?: unknown;
  legalFramework?: unknown;
  keyConcepts?: unknown;
  vulnerableVsSecure?: unknown;
  safeLabExercise?: unknown;
  quiz?: unknown;
  nextTopicSuggestions?: unknown;
}

export function buildEthicalHackingLesson(
  input: RawEthicalHackingLessonInput
): EthicalHackingLesson {
  const track = sanitizeTrack(input.track);
  const difficulty = sanitizeDifficulty(input.difficulty);
  const title = toSafeText(input.title, TRACK_LABELS[track], 140);
  const rawDuration = Number(input.durationMinutes);
  const durationMinutes = Number.isFinite(rawDuration)
    ? Math.max(5, Math.min(90, Math.round(rawDuration)))
    : 20;

  const summary = toSafeText(
    input.summary,
    `Leçon structurée pour comprendre le mécanisme de risque, apprendre à le détecter en environnement autorisé et appliquer des correctifs durables.`,
    800
  );

  const learningObjectives = Array.isArray(input.learningObjectives)
    ? input.learningObjectives
        .map((item) => toSafeText(item, '', 220))
        .filter(Boolean)
        .slice(0, 6)
    : [];

  const finalObjectives =
    learningObjectives.length > 0
      ? learningObjectives
      : [
          'Comprendre le fonctionnement interne et la cause racine de la vulnérabilité.',
          'Reconnaître le défaut lors d’une revue de code ou d’un audit autorisé.',
          'Mettre en place une protection défensive et vérifier qu’elle tient.',
        ];

  const rawConcepts = Array.isArray(input.keyConcepts) ? input.keyConcepts : [];
  const keyConcepts: EthicalHackingConcept[] = rawConcepts
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const rec = entry as Record<string, unknown>;
      const cTitle = toSafeText(rec.title, '', 140);
      const explanation = toSafeText(rec.explanation, '', 900);
      const defenseTip = toSafeText(rec.defenseTip, '', 500);
      if (!cTitle || !explanation) return null;
      return {
        title: cTitle,
        explanation,
        defenseTip:
          defenseTip ||
          'Appliquez le principe du moindre privilège et validez strictement chaque entrée côté serveur.',
      };
    })
    .filter((x): x is EthicalHackingConcept => x !== null)
    .slice(0, 6);

  if (keyConcepts.length === 0) {
    keyConcepts.push({
      title: 'Principe de cause racine',
      explanation:
        'Toute faille applicative ou réseau provient d’une hypothèse de confiance non vérifiée (entrée utilisateur, contrôle d’accès, configuration par défaut ou secret exposé).',
      defenseTip:
        'Identifiez chaque frontière de confiance et vérifiez systématiquement les entrées et les permissions côté serveur.',
    });
  }

  let vulnerableVsSecure: EthicalHackingCodeComparison | undefined;
  if (input.vulnerableVsSecure && typeof input.vulnerableVsSecure === 'object') {
    const rec = input.vulnerableVsSecure as Record<string, unknown>;
    const vulnerableCode = toSafeText(rec.vulnerableCode, '', 2400);
    const secureCode = toSafeText(rec.secureCode, '', 2400);
    if (vulnerableCode && secureCode) {
      vulnerableVsSecure = {
        label: toSafeText(rec.label, 'Comparaison : schéma vulnérable vs code sécurisé', 160),
        language: toSafeText(rec.language, 'typescript', 32),
        vulnerableCode,
        secureCode,
        whyItMatters: toSafeText(
          rec.whyItMatters,
          'Comparer les deux versions aide à repérer instantanément le motif risqué lors d’une revue de code.',
          600
        ),
      };
    }
  }

  const rawLab =
    input.safeLabExercise && typeof input.safeLabExercise === 'object'
      ? (input.safeLabExercise as Record<string, unknown>)
      : {};
  const labSteps = Array.isArray(rawLab.steps)
    ? rawLab.steps
        .map((s) => toSafeText(s, '', 360))
        .filter(Boolean)
        .slice(0, 8)
    : [];
  const rawPlatforms = Array.isArray(rawLab.recommendedPlatforms)
    ? rawLab.recommendedPlatforms
    : [];
  const sanitizedPlatforms = rawPlatforms
    .map((p) => {
      if (!p || typeof p !== 'object') return null;
      const rec = p as Record<string, unknown>;
      const name = toSafeText(rec.name, '', 100);
      const url = toSafeUrl(rec.url);
      if (!name || !url) return null;
      return { name, url };
    })
    .filter((x): x is { name: string; url: string } => x !== null)
    .slice(0, 4);

  const safeLabExercise: EthicalHackingLabExercise = {
    title: toSafeText(rawLab.title, `Atelier guidé : ${title}`, 160),
    environment: toSafeText(
      rawLab.environment,
      'Laboratoire local isolé (projet de test personnel ou conteneur Docker) ou plateforme légale d’entraînement.',
      260
    ),
    steps:
      labSteps.length > 0
        ? labSteps
        : [
            'Définissez clairement le périmètre autorisé (uniquement votre application de test locale ou une salle d’entraînement dédiée).',
            'Reproduisez la logique dans un environnement de laboratoire sans données réelles.',
            'Observez la faiblesse de manière contrôlée, documentez la cause racine et appliquez la correction sécurisée.',
            'Vérifiez par un test automatisé que la correction bloque le scénario risqué sans casser la fonction normale.',
          ],
    expectedOutcome: toSafeText(
      rawLab.expectedOutcome,
      'Savoir identifier la faiblesse en revue de code, expliquer son impact et valider le correctif défensif.',
      400
    ),
    recommendedPlatforms:
      sanitizedPlatforms.length > 0
        ? sanitizedPlatforms
        : TRACK_DEFAULT_PLATFORMS[track],
  };

  const rawQuiz = Array.isArray(input.quiz) ? input.quiz : [];
  const quiz: EthicalHackingQuizQuestion[] = rawQuiz
    .map((q, idx) => {
      if (!q || typeof q !== 'object') return null;
      const rec = q as Record<string, unknown>;
      const question = toSafeText(rec.question, '', 420);
      const options = Array.isArray(rec.options)
        ? rec.options
            .map((o) => toSafeText(o, '', 260))
            .filter(Boolean)
            .slice(0, 5)
        : [];
      const correctIndexRaw = Number(rec.correctIndex);
      if (!question || options.length < 2) return null;
      const correctIndex =
        Number.isInteger(correctIndexRaw) &&
        correctIndexRaw >= 0 &&
        correctIndexRaw < options.length
          ? correctIndexRaw
          : 0;
      return {
        id: `q-${idx + 1}`,
        question,
        options,
        correctIndex,
        explanation: toSafeText(
          rec.explanation,
          'Cette réponse correspond à la bonne pratique défensive recommandée par les référentiels OWASP.',
          460
        ),
      };
    })
    .filter((x): x is EthicalHackingQuizQuestion => x !== null)
    .slice(0, 5);

  const nextTopicSuggestions = Array.isArray(input.nextTopicSuggestions)
    ? input.nextTopicSuggestions
        .map((t) => toSafeText(t, '', 140))
        .filter(Boolean)
        .slice(0, 4)
    : [];

  return {
    id: `lesson-${crypto.randomBytes(5).toString('hex')}`,
    slug: slugifyTitle(title),
    title,
    track,
    trackLabel: TRACK_LABELS[track],
    difficulty,
    difficultyLabel: DIFFICULTY_LABELS[difficulty],
    durationMinutes,
    summary,
    learningObjectives: finalObjectives,
    legalFramework: toSafeText(
      input.legalFramework,
      DEFAULT_LEGAL_FRAMEWORK,
      460
    ),
    keyConcepts,
    vulnerableVsSecure,
    safeLabExercise,
    quiz,
    nextTopicSuggestions:
      nextTopicSuggestions.length > 0
        ? nextTopicSuggestions
        : TRACK_DEFAULT_NEXT_TOPICS[track],
    createdAt: Date.now(),
  };
}
