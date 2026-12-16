import type { OsintFinding } from '../src/types/sora.ts';
import {
  assertPublicDnsResolution,
  checkDomainSecurity,
  normalizeAndValidateDomain,
} from './osintTools.ts';

export type CvssAV = 'N' | 'A' | 'L' | 'P';
export type CvssAC = 'L' | 'H';
export type CvssPR = 'N' | 'L' | 'H';
export type CvssUI = 'N' | 'R';
export type CvssScope = 'U' | 'C';
export type CvssCIA = 'H' | 'L' | 'N';

export interface CvssInput {
  attackVector?: string;
  attackComplexity?: string;
  privilegesRequired?: string;
  userInteraction?: string;
  scope?: string;
  confidentiality?: string;
  integrity?: string;
  availability?: string;
}

export interface CvssResult {
  baseScore: number;
  severity: 'Aucune' | 'Faible' | 'Moyenne' | 'Élevée' | 'Critique';
  vectorString: string;
  impactScore: number;
  exploitabilityScore: number;
}

function roundUp1(val: number): number {
  return Math.ceil(val * 10 - 1e-6) / 10;
}

export function calculateCvssV31Score(input: CvssInput): CvssResult {
  const avRaw = (input.attackVector || 'N').trim().toUpperCase();
  const av: CvssAV =
    avRaw === 'A' || avRaw === 'L' || avRaw === 'P' ? avRaw : 'N';

  const acRaw = (input.attackComplexity || 'L').trim().toUpperCase();
  const ac: CvssAC = acRaw === 'H' ? 'H' : 'L';

  const prRaw = (input.privilegesRequired || 'N').trim().toUpperCase();
  const pr: CvssPR = prRaw === 'L' || prRaw === 'H' ? prRaw : 'N';

  const uiRaw = (input.userInteraction || 'N').trim().toUpperCase();
  const ui: CvssUI = uiRaw === 'R' ? 'R' : 'N';

  const sRaw = (input.scope || 'U').trim().toUpperCase();
  const scope: CvssScope = sRaw === 'C' ? 'C' : 'U';

  const normCia = (v: string | undefined): CvssCIA => {
    const u = (v || 'L').trim().toUpperCase();
    return u === 'H' || u === 'N' ? u : 'L';
  };
  const c = normCia(input.confidentiality);
  const i = normCia(input.integrity);
  const a = normCia(input.availability);

  const avWeights: Record<CvssAV, number> = { N: 0.85, A: 0.62, L: 0.55, P: 0.2 };
  const acWeights: Record<CvssAC, number> = { L: 0.77, H: 0.44 };
  const prWeightsUnchanged: Record<CvssPR, number> = {
    N: 0.85,
    L: 0.62,
    H: 0.27,
  };
  const prWeightsChanged: Record<CvssPR, number> = {
    N: 0.85,
    L: 0.68,
    H: 0.5,
  };
  const uiWeights: Record<CvssUI, number> = { N: 0.85, R: 0.62 };
  const ciaWeights: Record<CvssCIA, number> = { H: 0.56, L: 0.22, N: 0 };

  const iscBase =
    1 - (1 - ciaWeights[c]) * (1 - ciaWeights[i]) * (1 - ciaWeights[a]);
  const impact =
    scope === 'U'
      ? 6.42 * iscBase
      : 7.52 * (iscBase - 0.029) - 3.25 * Math.pow(iscBase - 0.02, 15);

  const prWeight =
    scope === 'C' ? prWeightsChanged[pr] : prWeightsUnchanged[pr];
  const exploitability =
    8.22 * avWeights[av] * acWeights[ac] * prWeight * uiWeights[ui];

  let baseScore = 0;
  if (impact > 0) {
    baseScore =
      scope === 'U'
        ? roundUp1(Math.min(impact + exploitability, 10))
        : roundUp1(Math.min(1.08 * (impact + exploitability), 10));
  }

  let severity: CvssResult['severity'] = 'Aucune';
  if (baseScore >= 9.0) severity = 'Critique';
  else if (baseScore >= 7.0) severity = 'Élevée';
  else if (baseScore >= 4.0) severity = 'Moyenne';
  else if (baseScore >= 0.1) severity = 'Faible';

  return {
    baseScore,
    severity,
    vectorString: `CVSS:3.1/AV:${av}/AC:${ac}/PR:${pr}/UI:${ui}/S:${scope}/C:${c}/I:${i}/A:${a}`,
    impactScore: Number(Math.max(0, impact).toFixed(1)),
    exploitabilityScore: Number(exploitability.toFixed(1)),
  };
}

export interface StaticAuditFinding {
  ruleId: string;
  severity: 'critique' | 'élevée' | 'moyenne' | 'faible';
  owasp: string;
  title: string;
  file: string;
  line: number;
  snippet: string;
  remediation: string;
}

interface StaticAuditRule {
  id: string;
  severity: StaticAuditFinding['severity'];
  owasp: string;
  title: string;
  pattern: RegExp;
  remediation: string;
}

const DEFENSIVE_SAST_RULES: StaticAuditRule[] = [
  {
    id: 'HARDCODED_SECRET',
    severity: 'critique',
    owasp: 'A07:2021 Identité & Secrets / CWE-798',
    title: 'Clé API, jeton ou secret potentiellement codé en dur',
    pattern:
      /(?:api[_-]?key|secret[_-]?key|client[_-]?secret|jwt[_-]?secret|private[_-]?key)\s*[:=]\s*['"`][A-Za-z0-9_\-./+=]{12,}['"`]/i,
    remediation:
      'Sortez immédiatement le secret du code source, révoquez-le et chargez-le via variable d’environnement (process.env / coffre de secrets).',
  },
  {
    id: 'SQL_STRING_INTERPOLATION',
    severity: 'critique',
    owasp: 'A03:2021 Injection / CWE-89',
    title: 'Construction dynamique de requête SQL exposée à une injection',
    pattern:
      /(?:\.query|\.execute|\.raw)\s*\(\s*`[^`]*\$\{[^}]+\}[^`]*`|(?:SELECT|INSERT|UPDATE|DELETE)\b[^;\n]*\+\s*(?:req\.|params\.|query\.|body\.|user)/i,
    remediation:
      'Utilisez exclusivement des requêtes préparées / paramétrées ($1, ?, ORM paramétré) et validez les entrées côté serveur.',
  },
  {
    id: 'COMMAND_INTERPOLATION',
    severity: 'critique',
    owasp: 'A03:2021 Injection / CWE-78',
    title: 'Exécution shell avec interpolation dynamique',
    pattern:
      /(?:exec|execSync|shell_exec|system|os\.system|subprocess\.(?:run|Popen)\([^)]*shell\s*=\s*True)\s*\([^)]*(?:\$\{|\+\s*(?:req\.|input|arg|user))/i,
    remediation:
      'Évitez les appels shell avec des chaînes interpolées ; utilisez execFile/spawn avec shell:false et une liste blanche stricte d’arguments.',
  },
  {
    id: 'EVAL_CODE_EXECUTION',
    severity: 'élevée',
    owasp: 'A03:2021 Injection / CWE-95',
    title: 'Évaluation dynamique de code (eval / new Function)',
    pattern: /\b(?:eval|new Function)\s*\(/,
    remediation:
      'Remplacez eval/new Function par un parseur JSON ou une table de correspondance statique.',
  },
  {
    id: 'UNSAFE_HTML_SINK',
    severity: 'élevée',
    owasp: 'A03:2021 XSS / CWE-79',
    title: 'Injection HTML directe sans assainissement visible (dangerouslySetInnerHTML / innerHTML)',
    pattern: /dangerouslySetInnerHTML\s*=|\.innerHTML\s*=|document\.write\s*\(/,
    remediation:
      'Utilisez le rendu textuel natif du framework ou passez tout HTML non fiable par DOMPurify avant insertion.',
  },
  {
    id: 'TLS_VERIFICATION_DISABLED',
    severity: 'critique',
    owasp: 'A02:2021 Échecs cryptographiques / CWE-295',
    title: 'Vérification des certificats TLS désactivée',
    pattern:
      /rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]?0|verify\s*=\s*False/,
    remediation:
      'Maintenez toujours la validation TLS active (rejectUnauthorized: true) et configurez la CA légitime si besoin.',
  },
  {
    id: 'WEAK_HASH_ALGO',
    severity: 'moyenne',
    owasp: 'A02:2021 Échecs cryptographiques / CWE-328',
    title: 'Algorithme de hachage obsolète (MD5 ou SHA-1)',
    pattern:
      /createHash\s*\(\s*['"](?:md5|sha1)['"]\s*\)|hashlib\.(?:md5|sha1)\s*\(/i,
    remediation:
      'Remplacez MD5/SHA-1 par SHA-256 pour l’intégrité et par Argon2id, bcrypt ou scrypt pour les mots de passe.',
  },
  {
    id: 'PERMISSIVE_CORS_CREDENTIALS',
    severity: 'élevée',
    owasp: 'A05:2021 Mauvaise configuration sécurité / CWE-942',
    title: 'CORS permissif ou origine wildcard à vérifier',
    pattern:
      /Access-Control-Allow-Origin['"]?\s*[:=,]\s*['"]\*['"]|cors\s*\(\s*\{\s*origin\s*:\s*(?:\*|true)/i,
    remediation:
      'Restreignez CORS à une liste blanche explicite d’origines autorisées, surtout si des cookies ou jetons sont échangés.',
  },
  {
    id: 'JWT_DECODE_NO_VERIFY',
    severity: 'élevée',
    owasp: 'A07:2021 Authentification / CWE-347',
    title: 'Décodage de JWT sans vérification de signature visible (jwt.decode)',
    pattern: /jwt\.decode\s*\(/,
    remediation:
      'Utilisez jwt.verify() avec un algorithme explicite (algorithms: ["HS256"] ou RS256) plutôt que jwt.decode().',
  },
];

export function auditSourceCodeDefensive(options: {
  files?: Array<{ path: string; content: string }>;
  codeSnippet?: string;
  label?: string;
}): {
  scannedFiles: number;
  totalFindings: number;
  summaryBySeverity: Record<StaticAuditFinding['severity'], number>;
  findings: StaticAuditFinding[];
} {
  const inputs: Array<{ path: string; content: string }> = [];
  if (Array.isArray(options.files) && options.files.length > 0) {
    for (const f of options.files.slice(0, 60)) {
      if (f?.path && typeof f?.content === 'string') {
        inputs.push({ path: f.path, content: f.content.slice(0, 120000) });
      }
    }
  } else if (options.codeSnippet?.trim()) {
    inputs.push({
      path: options.label?.trim() || 'extrait-code',
      content: options.codeSnippet.slice(0, 120000),
    });
  }

  const findings: StaticAuditFinding[] = [];
  const summaryBySeverity: Record<StaticAuditFinding['severity'], number> = {
    critique: 0,
    élevée: 0,
    moyenne: 0,
    faible: 0,
  };

  for (const file of inputs) {
    const lines = file.content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const lineText = lines[i];
      if (!lineText.trim() || lineText.trim().startsWith('//')) continue;
      for (const rule of DEFENSIVE_SAST_RULES) {
        if (rule.pattern.test(lineText)) {
          summaryBySeverity[rule.severity] += 1;
          findings.push({
            ruleId: rule.id,
            severity: rule.severity,
            owasp: rule.owasp,
            title: rule.title,
            file: file.path,
            line: i + 1,
            snippet: lineText.trim().slice(0, 160),
            remediation: rule.remediation,
          });
          if (findings.length >= 40) break;
        }
      }
      if (findings.length >= 40) break;
    }
    if (findings.length >= 40) break;
  }

  return {
    scannedFiles: inputs.length,
    totalFindings: findings.length,
    summaryBySeverity,
    findings,
  };
}

export async function auditWebSecurityPosture(
  rawDomain: string,
  userConfirmedAuthorization: boolean
): Promise<{
  finding?: OsintFinding;
  rawResult: Record<string, unknown>;
}> {
  if (!userConfirmedAuthorization) {
    return {
      rawResult: {
        status: 'authorization_required',
        instruction:
          'Confirme d’abord avec Babacar qu’il est propriétaire du domaine/système ou qu’il dispose d’une autorisation écrite explicite avant de lancer cet audit passif.',
      },
    };
  }

  const domain = normalizeAndValidateDomain(rawDomain);
  await assertPublicDnsResolution(domain);

  const [dnsCheck, httpsInfo, httpRedirectInfo, securityTxtPresent] =
    await Promise.all([
      checkDomainSecurity(domain),
      (async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5500);
        try {
          const res = await fetch(`https://${domain}/`, {
            method: 'GET',
            redirect: 'manual',
            signal: controller.signal,
            headers: { 'User-Agent': 'Sora-Defensive-Audit/1.0' },
          });
          const headers = res.headers;
          const rawCookies =
            typeof headers.getSetCookie === 'function'
              ? headers.getSetCookie()
              : headers.get('set-cookie')
              ? [headers.get('set-cookie')!]
              : [];

          const csp = headers.get('content-security-policy') || '';
          const hsts = headers.get('strict-transport-security') || '';
          const xfo = headers.get('x-frame-options') || '';
          const xcto = headers.get('x-content-type-options') || '';
          const referrer = headers.get('referrer-policy') || '';
          const permissions = headers.get('permissions-policy') || '';
          const coop = headers.get('cross-origin-opener-policy') || '';
          const serverHeader = headers.get('server') || '';
          const poweredBy = headers.get('x-powered-by') || '';

          return {
            reachable: true,
            status: res.status,
            hsts,
            csp,
            xfo,
            xcto,
            referrer,
            permissions,
            coop,
            serverHeader,
            poweredBy,
            cookies: rawCookies,
          };
        } catch {
          return {
            reachable: false,
            status: 0,
            hsts: '',
            csp: '',
            xfo: '',
            xcto: '',
            referrer: '',
            permissions: '',
            coop: '',
            serverHeader: '',
            poweredBy: '',
            cookies: [] as string[],
          };
        } finally {
          clearTimeout(timer);
        }
      })(),
      (async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        try {
          const res = await fetch(`http://${domain}/`, {
            method: 'HEAD',
            redirect: 'manual',
            signal: controller.signal,
          });
          const loc = res.headers.get('location') || '';
          return {
            status: res.status,
            redirectsToHttps:
              res.status >= 300 &&
              res.status < 400 &&
              loc.toLowerCase().startsWith('https://'),
            location: loc,
          };
        } catch {
          return { status: 0, redirectsToHttps: false, location: '' };
        } finally {
          clearTimeout(timer);
        }
      })(),
      (async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        try {
          const res = await fetch(`https://${domain}/.well-known/security.txt`, {
            method: 'HEAD',
            redirect: 'manual',
            signal: controller.signal,
          });
          return res.ok;
        } catch {
          return false;
        } finally {
          clearTimeout(timer);
        }
      })(),
    ]);

  let score = 100;
  const weaknesses: string[] = [];
  const recommendations: string[] = [];

  if (!httpsInfo.reachable) {
    score -= 35;
    weaknesses.push('Point de terminaison HTTPS inaccessible sur le port 443.');
    recommendations.push('Activer TLS 1.2/1.3 valide sur le domaine.');
  } else {
    if (!httpRedirectInfo.redirectsToHttps && httpRedirectInfo.status > 0) {
      score -= 10;
      weaknesses.push('Le trafic HTTP ne redirige pas automatiquement vers HTTPS.');
      recommendations.push('Configurer une redirection 301/308 permanente HTTP -> HTTPS.');
    }
    if (!httpsInfo.hsts) {
      score -= 15;
      weaknesses.push('En-tête Strict-Transport-Security (HSTS) absent.');
      recommendations.push(
        'Ajouter Strict-Transport-Security: max-age=31536000; includeSubDomains.'
      );
    }
    if (!httpsInfo.csp) {
      score -= 15;
      weaknesses.push('En-tête Content-Security-Policy (CSP) absent.');
      recommendations.push(
        'Définir une CSP stricte limitant script-src, object-src et frame-ancestors.'
      );
    } else if (
      httpsInfo.csp.toLowerCase().includes("'unsafe-inline'") ||
      httpsInfo.csp.toLowerCase().includes("'unsafe-eval'")
    ) {
      score -= 6;
      weaknesses.push(
        'La CSP autorise unsafe-inline ou unsafe-eval, affaiblissant la protection XSS.'
      );
      recommendations.push('Migrer progressivement vers des nonces ou hashes CSP.');
    }
    if (
      !httpsInfo.xfo &&
      !httpsInfo.csp.toLowerCase().includes('frame-ancestors')
    ) {
      score -= 10;
      weaknesses.push('Protection anti-clickjacking absente (X-Frame-Options ou frame-ancestors).');
      recommendations.push("Ajouter X-Frame-Options: DENY (ou CSP frame-ancestors 'none').");
    }
    if (httpsInfo.xcto.toLowerCase() !== 'nosniff') {
      score -= 7;
      weaknesses.push('En-tête X-Content-Type-Options: nosniff manquant.');
      recommendations.push('Ajouter X-Content-Type-Options: nosniff.');
    }
    if (!httpsInfo.referrer) {
      score -= 5;
      weaknesses.push('En-tête Referrer-Policy absent.');
      recommendations.push('Ajouter Referrer-Policy: strict-origin-when-cross-origin.');
    }
    if (!httpsInfo.permissions) {
      score -= 4;
      weaknesses.push('En-tête Permissions-Policy absent.');
      recommendations.push(
        'Limiter les APIs sensibles du navigateur via Permissions-Policy.'
      );
    }
    if (httpsInfo.poweredBy) {
      score -= 4;
      weaknesses.push(`Bannière applicative exposée (X-Powered-By: ${httpsInfo.poweredBy}).`);
      recommendations.push('Désactiver l’en-tête X-Powered-By en production.');
    }
    for (const c of httpsInfo.cookies) {
      const low = c.toLowerCase();
      if (!low.includes('httponly') || !low.includes('secure')) {
        score -= 8;
        weaknesses.push(
          'Un cookie renvoyé par le serveur omet les attributs Secure ou HttpOnly.'
        );
        recommendations.push('Marquer tous les cookies de session avec Secure; HttpOnly; SameSite=Lax/Strict.');
        break;
      }
    }
  }

  if (dnsCheck.rawResult.dmarc === null) {
    score -= 6;
    weaknesses.push('Enregistrement DNS DMARC absent (risque d’usurpation e-mail).');
    recommendations.push('Publier un enregistrement _dmarc TXT (au minimum p=quarantine).');
  }

  score = Math.max(0, Math.min(100, score));
  const grade =
    score >= 90
      ? 'A (Très solide)'
      : score >= 75
      ? 'B (Correcte, améliorable)'
      : score >= 55
      ? 'C (Vulnérabilités de durcissement)'
      : 'D/F (Action prioritaire requise)';

  const finding: OsintFinding = {
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    target: domain,
    kind: 'audit',
    summary: `Audit passif de posture sécurité pour ${domain} — Score ${score}/100`,
    details: {
      Score_posture: `${score}/100 (${grade})`,
      Redirection_HTTPS: httpRedirectInfo.redirectsToHttps,
      HSTS: httpsInfo.hsts || 'Absent',
      CSP: httpsInfo.csp ? 'Présente' : 'Absente',
      Clickjacking_XFO: httpsInfo.xfo || (httpsInfo.csp.includes('frame-ancestors') ? 'Via CSP' : 'Absent'),
      X_Content_Type_Options: httpsInfo.xcto || 'Absent',
      Referrer_Policy: httpsInfo.referrer || 'Absent',
      Security_txt: securityTxtPresent,
      DMARC: dnsCheck.rawResult.dmarc ? 'Présent' : 'Absent',
      Points_faibles: weaknesses.length > 0 ? weaknesses : ['Aucun point critique détecté en surface'],
    },
    timestamp: Date.now(),
  };

  return {
    finding,
    rawResult: {
      domain,
      authorized: true,
      postureScore: score,
      grade,
      httpsReachable: httpsInfo.reachable,
      httpRedirectsToHttps: httpRedirectInfo.redirectsToHttps,
      securityTxtPresent,
      headers: {
        hsts: httpsInfo.hsts || null,
        csp: httpsInfo.csp || null,
        xFrameOptions: httpsInfo.xfo || null,
        xContentTypeOptions: httpsInfo.xcto || null,
        referrerPolicy: httpsInfo.referrer || null,
        permissionsPolicy: httpsInfo.permissions || null,
        coop: httpsInfo.coop || null,
        exposedPoweredBy: httpsInfo.poweredBy || null,
      },
      weaknesses,
      recommendations,
    },
  };
}
