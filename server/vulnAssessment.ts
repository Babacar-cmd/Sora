import dns from 'node:dns/promises';
import net from 'node:net';
import type {
  OsintFinding,
  PresentationSlide,
  SecurityAuditReport,
  SecurityAuditSeverity,
  SharedResource,
  VulnerabilityAssessmentMode,
  VulnerabilityAssessmentResult,
  VulnerabilityComplianceSummary,
  VulnerabilityFinding,
} from '../src/types/sora.ts';
import {
  assertPublicDnsResolution,
  isPrivateOrReservedIp,
  normalizeAndValidateDomain,
} from './osintTools.ts';
import {
  getGenericPortRule,
  PORT_SECURITY_KB,
} from './passivePerimeterScan.ts';
import {
  auditWebSecurityPosture,
  calculateCvssV31Score,
} from './securityAuditTools.ts';
import { buildSecurityAuditReport } from './securityAuditReport.ts';
import { createPresentationShare } from './shareStore.ts';

export interface VulnerabilityAssessmentInput {
  mode: VulnerabilityAssessmentMode;
  target?: string;
  rawImport?: string;
  userConfirmedAuthorization: boolean;
  generateFiles?: boolean;
}

export interface VulnerabilityAssessmentOutput {
  assessment: VulnerabilityAssessmentResult;
  report: SecurityAuditReport;
  finding: OsintFinding;
  share?: SharedResource;
}

interface RawParsedVuln {
  pluginOrOid?: string;
  title: string;
  source: VulnerabilityFinding['source'];
  cvssScore?: number;
  cvssVector?: string;
  severityHint?: SecurityAuditSeverity;
  cves: string[];
  cwe?: string;
  affectedAsset: string;
  synopsis: string;
  solution: string;
  evidenceSnippet?: string;
}

interface NvdCveSummary {
  description?: string;
  cvssScore?: number;
  cvssVector?: string;
  cwe?: string;
}

interface EpssItem {
  epss: number;
  percentile: number;
}

interface KevEntry {
  cveID: string;
  dueDate?: string;
  requiredAction?: string;
}

let cachedKevMap: { fetchedAt: number; map: Map<string, KevEntry> } | null = null;

const KEV_TTL_MS = 6 * 60 * 60 * 1000;

const CWE_OWASP_MAP: Record<string, { owasp: string; cis: string; iso: string }> = {
  'CWE-89': {
    owasp: 'A03:2021 Injection',
    cis: 'CIS 16.4 (Entrées validées / requêtes paramétrées)',
    iso: 'ISO 27001 A.8.28 (Codage sécurisé)',
  },
  'CWE-79': {
    owasp: 'A03:2021 Injection (XSS)',
    cis: 'CIS 16.4 (Encodage de sortie & CSP)',
    iso: 'ISO 27001 A.8.28 (Codage sécurisé)',
  },
  'CWE-78': {
    owasp: 'A03:2021 Injection de commandes',
    cis: 'CIS 16.4 (Validation stricte des entrées)',
    iso: 'ISO 27001 A.8.28 (Codage sécurisé)',
  },
  'CWE-22': {
    owasp: 'A01:2021 Contrôle d’accès défaillant',
    cis: 'CIS 16.12 (Contrôles de chemin & moindre privilège)',
    iso: 'ISO 27001 A.8.3 (Restriction d’accès)',
  },
  'CWE-287': {
    owasp: 'A07:2021 Échecs d’authentification',
    cis: 'CIS 6.5 (MFA & authentification robuste)',
    iso: 'ISO 27001 A.8.5 (Authentification sécurisée)',
  },
  'CWE-306': {
    owasp: 'A07:2021 Authentification manquante',
    cis: 'CIS 6.3 (Authentification centralisée)',
    iso: 'ISO 27001 A.8.5 (Authentification sécurisée)',
  },
  'CWE-319': {
    owasp: 'A02:2021 Échecs cryptographiques',
    cis: 'CIS 3.10 (Chiffrement des données en transit)',
    iso: 'ISO 27001 A.8.24 (Utilisation de la cryptographie)',
  },
  'CWE-327': {
    owasp: 'A02:2021 Algorithme cryptographique faible',
    cis: 'CIS 3.10 (TLS 1.2/1.3 & algorithmes modernes)',
    iso: 'ISO 27001 A.8.24 (Utilisation de la cryptographie)',
  },
  'CWE-918': {
    owasp: 'A10:2021 Falsification de requête serveur (SSRF)',
    cis: 'CIS 12.2 (Architecture réseau & filtrage sortant)',
    iso: 'ISO 27001 A.8.22 (Ségrégation des réseaux)',
  },
  'CWE-502': {
    owasp: 'A08:2021 Intégrité des logiciels et données',
    cis: 'CIS 16.11 (Désérialisation sécurisée)',
    iso: 'ISO 27001 A.8.28 (Codage sécurisé)',
  },
  'CWE-798': {
    owasp: 'A07:2021 Secrets codés en dur',
    cis: 'CIS 5.4 (Gestion des identifiants)',
    iso: 'ISO 27001 A.5.17 (Informations d’authentification)',
  },
  'CWE-284': {
    owasp: 'A01:2021 Contrôle d’accès défaillant',
    cis: 'CIS 4.4 (Durcissement pare-feu / accès)',
    iso: 'ISO 27001 A.8.20 (Sécurité des réseaux)',
  },
  'CWE-119': {
    owasp: 'A06:2021 Composant vulnérable (mémoire)',
    cis: 'CIS 7.3 (Gestion automatisée des correctifs OS/logiciels)',
    iso: 'ISO 27001 A.8.8 (Gestion des vulnérabilités techniques)',
  },
  'CWE-416': {
    owasp: 'A06:2021 Composant vulnérable (Use-After-Free)',
    cis: 'CIS 7.3 (Correctifs de sécurité prioritaires)',
    iso: 'ISO 27001 A.8.8 (Gestion des vulnérabilités techniques)',
  },
  'CWE-787': {
    owasp: 'A06:2021 Composant vulnérable (débordement mémoire)',
    cis: 'CIS 7.3 (Correctifs de sécurité prioritaires)',
    iso: 'ISO 27001 A.8.8 (Gestion des vulnérabilités techniques)',
  },
};

function decodeXml(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function getXmlAttr(tag: string, name: string): string | undefined {
  const re = new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, 'i');
  const m = tag.match(re);
  return m ? decodeXml(m[1]) : undefined;
}

function getXmlTagText(block: string, tagName: string): string | undefined {
  const re = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? decodeXml(m[1]) : undefined;
}

function getAllXmlTagTexts(block: string, tagName: string): string[] {
  const re = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'gi');
  const out: string[] = [];
  for (const m of block.matchAll(re)) {
    const val = decodeXml(m[1]);
    if (val) out.push(val);
  }
  return out;
}

function scoreToSeverity(score: number): SecurityAuditSeverity {
  if (score >= 9.0) return 'critique';
  if (score >= 7.0) return 'élevée';
  if (score >= 4.0) return 'moyenne';
  return 'faible';
}

function scoreFromCvssVector(vector: string): {
  score: number;
  vector: string;
  severity: SecurityAuditSeverity;
} {
  const get = (k: string) =>
    vector.match(new RegExp(`/${k}:([A-Z])`))?.[1];
  const res = calculateCvssV31Score({
    attackVector: get('AV') || 'N',
    attackComplexity: get('AC') || 'L',
    privilegesRequired: get('PR') || 'N',
    userInteraction: get('UI') || 'N',
    scope: get('S') || 'U',
    confidentiality: get('C') || 'L',
    integrity: get('I') || 'L',
    availability: get('A') || 'N',
  });
  return {
    score: res.baseScore,
    vector,
    severity: scoreToSeverity(res.baseScore),
  };
}

function severityFromNessusCode(code: number): SecurityAuditSeverity {
  if (code >= 4) return 'critique';
  if (code === 3) return 'élevée';
  if (code === 2) return 'moyenne';
  return 'faible';
}

function defaultCvssForSeverity(sev: SecurityAuditSeverity): { score: number; vector: string } {
  if (sev === 'critique') {
    return { score: 9.1, vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:L' };
  }
  if (sev === 'élevée') {
    return { score: 7.5, vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N' };
  }
  if (sev === 'moyenne') {
    return { score: 5.3, vector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:L/I:L/A:N' };
  }
  return { score: 3.1, vector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:L/I:N/A:N' };
}

function extractCvesFromText(text: string): string[] {
  const matches = text.match(/\bCVE-\d{4}-\d{4,7}\b/gi) ?? [];
  return Array.from(new Set(matches.map((m) => m.toUpperCase())));
}

function extractCweFromText(text: string): string | undefined {
  const m = text.match(/\bCWE-(\d{1,5})\b/i);
  return m ? `CWE-${m[1]}` : undefined;
}

/**
 * Pure offline parser for Nessus (.nessus XML) scan reports.
 */
export function parseNessusXml(rawXml: string): RawParsedVuln[] {
  const text = rawXml.slice(0, 1_500_000);
  const hostBlocks = text.match(/<ReportHost\b[\s\S]*?<\/ReportHost>/gi) ?? [];
  const out: RawParsedVuln[] = [];

  for (const hostBlock of hostBlocks.slice(0, 80)) {
    const hostHeader = hostBlock.match(/<ReportHost\b([^>]*)>/i);
    const hostName = (hostHeader && getXmlAttr(hostHeader[1], 'name')) || 'hote-inconnu';

    const items = hostBlock.match(/<ReportItem\b[\s\S]*?<\/ReportItem>/gi) ?? [];
    for (const item of items.slice(0, 150)) {
      const itemHeader = item.match(/<ReportItem\b([^>]*)>/i);
      if (!itemHeader) continue;
      const attrs = itemHeader[1];
      const severityNum = Number(getXmlAttr(attrs, 'severity') ?? '0');
      // Skip purely informational noise (severity 0) unless it explicitly carries a CVE
      const cves = Array.from(
        new Set(
          getAllXmlTagTexts(item, 'cve')
            .map((c) => c.toUpperCase())
            .filter((c) => /^CVE-\d{4}-\d{4,7}$/.test(c))
        )
      );
      if (severityNum <= 0 && cves.length === 0) continue;

      const port = getXmlAttr(attrs, 'port') || '0';
      const protocol = getXmlAttr(attrs, 'protocol') || 'tcp';
      const svcName = getXmlAttr(attrs, 'svc_name') || '';
      const pluginID = getXmlAttr(attrs, 'pluginID');
      const pluginName = getXmlAttr(attrs, 'pluginName') || 'Constat Nessus';

      const cvss3ScoreRaw = Number(getXmlTagText(item, 'cvss3_base_score') || '');
      const cvss2ScoreRaw = Number(getXmlTagText(item, 'cvss_base_score') || '');
      const cvssScore =
        Number.isFinite(cvss3ScoreRaw) && cvss3ScoreRaw > 0
          ? cvss3ScoreRaw
          : Number.isFinite(cvss2ScoreRaw) && cvss2ScoreRaw > 0
          ? cvss2ScoreRaw
          : undefined;
      const cvssVector =
        getXmlTagText(item, 'cvss3_vector') || getXmlTagText(item, 'cvss_vector');

      const synopsis =
        getXmlTagText(item, 'synopsis') ||
        getXmlTagText(item, 'description')?.slice(0, 320) ||
        'Vulnérabilité signalée dans l’export Nessus importé.';
      const solution =
        getXmlTagText(item, 'solution') ||
        'Appliquez les correctifs officiels de l’éditeur et vérifiez le durcissement du service.';
      const pluginOutput = getXmlTagText(item, 'plugin_output');
      const cweTag = getXmlTagText(item, 'cwe');
      const cwe =
        (cweTag ? extractCweFromText(`CWE-${cweTag.replace(/^CWE-/i, '')}`) : undefined) ||
        extractCweFromText(synopsis) ||
        extractCweFromText(pluginName);

      const affectedAsset =
        port && port !== '0'
          ? `${hostName}:${port}/${protocol}${svcName ? ` (${svcName})` : ''}`
          : hostName;

      out.push({
        pluginOrOid: pluginID ? `NESSUS-${pluginID}` : undefined,
        title: pluginName.slice(0, 140),
        source: 'nessus',
        cvssScore,
        cvssVector: cvssVector?.startsWith('CVSS:3') ? cvssVector : undefined,
        severityHint: cvssScore ? scoreToSeverity(cvssScore) : severityFromNessusCode(severityNum),
        cves,
        cwe,
        affectedAsset,
        synopsis: synopsis.slice(0, 500),
        solution: solution.slice(0, 500),
        evidenceSnippet: pluginOutput ? pluginOutput.slice(0, 260) : undefined,
      });
    }
  }
  return out;
}

/**
 * Pure offline parser for OpenVAS / Greenbone (GVM XML) scan reports.
 */
export function parseOpenVasXml(rawXml: string): RawParsedVuln[] {
  const text = rawXml.slice(0, 1_500_000);
  const resultBlocks = text.match(/<result\b[\s\S]*?<\/result>/gi) ?? [];
  const out: RawParsedVuln[] = [];

  for (const block of resultBlocks.slice(0, 250)) {
    const threat = (getXmlTagText(block, 'threat') || '').toLowerCase();
    const severityNum = Number(getXmlTagText(block, 'severity') || '');
    const refsSection = block.match(/<refs\b[\s\S]*?<\/refs>/i)?.[0] || '';
    const refMatches = [...refsSection.matchAll(/<ref\b([^>]*)\/?>/gi)];
    const cves = Array.from(
      new Set(
        refMatches
          .filter((m) => (getXmlAttr(m[1], 'type') || '').toLowerCase() === 'cve')
          .map((m) => (getXmlAttr(m[1], 'id') || '').toUpperCase())
          .filter((id) => /^CVE-\d{4}-\d{4,7}$/.test(id))
      )
    );
    const legacyCveTag = getXmlTagText(block, 'cve');
    if (legacyCveTag && legacyCveTag.toUpperCase() !== 'NOCVE') {
      for (const c of extractCvesFromText(legacyCveTag)) {
        if (!cves.includes(c)) cves.push(c);
      }
    }

    if ((threat === 'log' || severityNum <= 0) && cves.length === 0) continue;

    const host = getXmlTagText(block, 'host') || 'hote-inconnu';
    const port = getXmlTagText(block, 'port') || 'general';
    const nvtBlock = block.match(/<nvt\b[\s\S]*?<\/nvt>/i)?.[0] || '';
    const nvtHeader = nvtBlock.match(/<nvt\b([^>]*)>/i);
    const oid = nvtHeader ? getXmlAttr(nvtHeader[1], 'oid') : undefined;
    const name =
      getXmlTagText(nvtBlock, 'name') ||
      getXmlTagText(block, 'name') ||
      'Constat OpenVAS / GVM';

    const cvssBase = Number(getXmlTagText(nvtBlock, 'cvss_base') || '');
    const cvssScore =
      Number.isFinite(cvssBase) && cvssBase > 0
        ? cvssBase
        : Number.isFinite(severityNum) && severityNum > 0
        ? severityNum
        : undefined;

    const tags = getXmlTagText(nvtBlock, 'tags') || '';
    const tagValue = (key: string): string | undefined => {
      const m = tags.match(new RegExp(`${key}=([^|]+)`, 'i'));
      return m ? m[1].trim() : undefined;
    };

    const rawDescription = getXmlTagText(block, 'description') || '';
    const synopsis =
      tagValue('summary') ||
      tagValue('impact') ||
      rawDescription.slice(0, 320) ||
      'Vulnérabilité détectée dans l’export OpenVAS / GVM importé.';
    const solution =
      getXmlTagText(nvtBlock, 'solution') ||
      tagValue('solution') ||
      'Appliquez les correctifs de sécurité recommandés et durcissez la configuration du service.';
    const cvssVector = getXmlTagText(block, 'severity_vector') || tagValue('cvss_base_vector');
    const cwe = extractCweFromText(rawDescription) || extractCweFromText(name) || extractCweFromText(tags);

    const severityHint: SecurityAuditSeverity = cvssScore
      ? scoreToSeverity(cvssScore)
      : threat.includes('crit')
      ? 'critique'
      : threat.includes('high')
      ? 'élevée'
      : threat.includes('medium')
      ? 'moyenne'
      : 'faible';

    out.push({
      pluginOrOid: oid ? `OVAS-${oid.split('.').slice(-3).join('.')}` : undefined,
      title: name.slice(0, 140),
      source: 'openvas',
      cvssScore,
      cvssVector: cvssVector?.startsWith('CVSS:3') ? cvssVector : undefined,
      severityHint,
      cves,
      cwe,
      affectedAsset: port && !port.startsWith('general') ? `${host} (${port})` : host,
      synopsis: synopsis.slice(0, 500),
      solution: solution.slice(0, 500),
      evidenceSnippet: rawDescription ? rawDescription.slice(0, 260) : undefined,
    });
  }
  return out;
}

/**
 * Pure offline parser for CVE lists, SBOM/package.json dependencies, or plain product/service lines.
 */
export function parseCveOrSbomInput(rawInput: string, defaultTarget: string): RawParsedVuln[] {
  const out: RawParsedVuln[] = [];
  const text = rawInput.trim().slice(0, 500_000);
  if (!text) return out;

  // 1. Direct CVE IDs anywhere in input
  const cves = extractCvesFromText(text);
  for (const cve of cves.slice(0, 35)) {
    out.push({
      pluginOrOid: cve,
      title: `Analyse de vulnérabilité — ${cve}`,
      source: 'nvd_epss',
      cves: [cve],
      affectedAsset: defaultTarget || 'Périmètre déclaré',
      synopsis: `Vérification défensive de la référence ${cve} (NVD CVSS v3.1, EPSS et CISA KEV).`,
      solution:
        'Appliquez le correctif officiel éditeur correspondant à la version affectée et vérifiez la mitigation réseau.',
    });
  }

  // 2. Also detect simple Nmap/port-service lines if no CVEs found
  if (out.length === 0) {
    for (const line of text.split(/\r?\n/).slice(0, 80)) {
      const m = line.trim().match(/^([a-zA-Z0-9.:_-]+)[:\s]+(\d{1,5})(?:[:/\s-]+(.+))?$/);
      if (m) {
        const port = Number(m[2]);
        if (port >= 1 && port <= 65535) {
          const rule = PORT_SECURITY_KB[port] ?? getGenericPortRule(port, m[3]?.trim());
          const calc = scoreFromCvssVector(rule.cvssVector);
          out.push({
            pluginOrOid: `SVC-${port}`,
            title: `Service exposé à durcir — Port ${port} (${m[3]?.trim() || rule.service})`,
            source: 'sbom',
            cvssScore: calc.score,
            cvssVector: calc.vector,
            severityHint: calc.severity,
            cves: [],
            cwe: extractCweFromText(rule.owasp),
            affectedAsset: `${m[1]}:${port}`,
            synopsis: rule.businessImpact,
            solution: rule.remediation,
          });
        }
      }
    }
  }

  // 3. Check JSON package.json / SBOM style dependencies if still empty
  if (out.length === 0 && (text.startsWith('{') || text.startsWith('['))) {
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const deps = {
        ...(parsed.dependencies && typeof parsed.dependencies === 'object'
          ? (parsed.dependencies as Record<string, unknown>)
          : {}),
        ...(parsed.devDependencies && typeof parsed.devDependencies === 'object'
          ? (parsed.devDependencies as Record<string, unknown>)
          : {}),
      };
      const names = Object.entries(deps).slice(0, 12);
      for (const [pkg, ver] of names) {
        const low = pkg.toLowerCase();
        const isHighProfile = [
          'express',
          'lodash',
          'jsonwebtoken',
          'axios',
          'mongoose',
          'sequelize',
          'next',
          'react',
          'xml2js',
          'tar',
          'minimist',
          'multer',
          'nodemailer',
        ].some((k) => low.includes(k));
        if (isHighProfile) {
          out.push({
            pluginOrOid: `DEP-${pkg.slice(0, 20)}`,
            title: `Audit de dépendance recommandé — ${pkg} (${String(ver)})`,
            source: 'sbom',
            cvssScore: 5.3,
            cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N',
            severityHint: 'moyenne',
            cves: [],
            cwe: 'CWE-1104',
            affectedAsset: `Dépendance ${pkg}@${String(ver)}`,
            synopsis: `Composant critique fréquemment audité (${pkg}). Vérifiez sa version exacte face aux avis de sécurité éditeur (npm audit / OSV).`,
            solution: `Exécutez \`npm audit --omit=dev\` ou un contrôle SCA hors-ligne et mettez à jour ${pkg} vers la dernière version corrigée.`,
          });
        }
      }
    } catch {
      // ignore invalid json
    }
  }

  return out;
}

async function fetchJsonSafe<T>(url: string, timeoutMs = 4500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Sora-Defensive-VulnAssessment/1.0',
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function loadCisaKevMap(): Promise<Map<string, KevEntry>> {
  const now = Date.now();
  if (cachedKevMap && now - cachedKevMap.fetchedAt < KEV_TTL_MS) {
    return cachedKevMap.map;
  }
  const data = await fetchJsonSafe<{
    vulnerabilities?: Array<{
      cveID?: string;
      dueDate?: string;
      requiredAction?: string;
    }>;
  }>(
    'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json',
    4500
  );
  const map = new Map<string, KevEntry>();
  if (Array.isArray(data?.vulnerabilities)) {
    for (const v of data.vulnerabilities) {
      if (typeof v?.cveID === 'string' && v.cveID.startsWith('CVE-')) {
        map.set(v.cveID.toUpperCase(), {
          cveID: v.cveID.toUpperCase(),
          dueDate: v.dueDate,
          requiredAction: v.requiredAction,
        });
      }
    }
  }
  if (map.size > 0) {
    cachedKevMap = { fetchedAt: now, map };
  }
  return map;
}

async function fetchEpssBatch(cves: string[]): Promise<Map<string, EpssItem>> {
  const out = new Map<string, EpssItem>();
  const batch = cves.slice(0, 25);
  if (batch.length === 0) return out;
  const data = await fetchJsonSafe<{
    data?: Array<{ cve?: string; epss?: string; percentile?: string }>;
  }>(
    `https://api.first.org/data/v1/epss?cve=${encodeURIComponent(batch.join(','))}`,
    4500
  );
  if (Array.isArray(data?.data)) {
    for (const item of data.data) {
      const id = String(item.cve || '').toUpperCase();
      const epss = Number(item.epss);
      const percentile = Number(item.percentile);
      if (id && Number.isFinite(epss)) {
        out.set(id, {
          epss: Math.max(0, Math.min(1, epss)),
          percentile: Number.isFinite(percentile)
            ? Math.max(0, Math.min(1, percentile))
            : 0,
        });
      }
    }
  }
  return out;
}

async function fetchNvdCve(cveId: string): Promise<NvdCveSummary | null> {
  const data = await fetchJsonSafe<{
    vulnerabilities?: Array<{
      cve?: {
        descriptions?: Array<{ lang?: string; value?: string }>;
        metrics?: {
          cvssMetricV31?: Array<{
            cvssData?: { baseScore?: number; vectorString?: string };
          }>;
          cvssMetricV30?: Array<{
            cvssData?: { baseScore?: number; vectorString?: string };
          }>;
        };
        weaknesses?: Array<{
          description?: Array<{ value?: string }>;
        }>;
      };
    }>;
  }>(
    `https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=${encodeURIComponent(cveId)}`,
    4500
  );
  const cve = data?.vulnerabilities?.[0]?.cve;
  if (!cve) return null;
  const desc =
    cve.descriptions?.find((d) => d.lang === 'fr')?.value ||
    cve.descriptions?.find((d) => d.lang === 'en')?.value;
  const m31 = cve.metrics?.cvssMetricV31?.[0]?.cvssData;
  const m30 = cve.metrics?.cvssMetricV30?.[0]?.cvssData;
  const rawCwe = cve.weaknesses?.[0]?.description?.[0]?.value;
  return {
    description: desc?.slice(0, 480),
    cvssScore: m31?.baseScore ?? m30?.baseScore,
    cvssVector: m31?.vectorString ?? m30?.vectorString,
    cwe: rawCwe ? extractCweFromText(rawCwe) : undefined,
  };
}

function computePriorityAndSla(opts: {
  cvssScore: number;
  epssScore?: number;
  cisaKev: boolean;
}): { priority: 'P0' | 'P1' | 'P2' | 'P3'; slaLabel: string; riskScore: number } {
  let riskScore = opts.cvssScore * 8;
  if (opts.cisaKev) riskScore += 28;
  if (typeof opts.epssScore === 'number') {
    riskScore += Math.round(opts.epssScore * 20);
  }
  riskScore = Math.max(0, Math.min(100, Math.round(riskScore)));

  if (opts.cisaKev || (opts.cvssScore >= 9.0 && (opts.epssScore ?? 0) >= 0.1)) {
    return { priority: 'P0', slaLabel: 'Urgence 24–48h', riskScore };
  }
  if (opts.cvssScore >= 8.0 || (opts.epssScore ?? 0) >= 0.3) {
    return { priority: 'P1', slaLabel: 'Sous 72h', riskScore };
  }
  if (opts.cvssScore >= 5.0 || (opts.epssScore ?? 0) >= 0.05) {
    return { priority: 'P2', slaLabel: 'Sous 14 jours', riskScore };
  }
  return { priority: 'P3', slaLabel: 'Sous 30 jours', riskScore };
}

function buildSlidesFromAssessment(
  assessment: VulnerabilityAssessmentResult
): PresentationSlide[] {
  const slides: PresentationSlide[] = [];

  slides.push({
    title: assessment.title,
    highlight: `Indice d’exposition : ${assessment.globalExposureIndex}/100 · Risque ${assessment.overallRiskLevel.toUpperCase()}`,
    bullets: [
      `Cible / Périmètre : ${assessment.target}`,
      `Priorités : P0 (${assessment.countsByPriority.P0}) · P1 (${assessment.countsByPriority.P1}) · P2 (${assessment.countsByPriority.P2}) · P3 (${assessment.countsByPriority.P3})`,
      `CVE uniques : ${assessment.uniqueCvesCount} · CISA KEV : ${assessment.kevCount} · EPSS élevé (≥10 %) : ${assessment.highEpssCount}`,
      `Hôtes / actifs impactés : ${assessment.affectedHostsCount}`,
    ],
  });

  slides.push({
    title: 'Synthèse exécutive & sources de renseignement',
    bullets: [
      assessment.summary,
      `Sources : ${assessment.sourcesUsed.join(', ')}`,
      ...assessment.compliance.map(
        (c) => `${c.framework} — ${c.status.toUpperCase()} (${c.note})`
      ),
    ],
  });

  const top = assessment.findings.slice(0, 15);
  for (let i = 0; i < top.length; i += 5) {
    const slice = top.slice(i, i + 5);
    slides.push({
      title: `Vulnérabilités priorisées (${i + 1}–${i + slice.length})`,
      bullets: slice.map(
        (f) =>
          `[${f.priority} · ${f.slaLabel}] ${f.title} (CVSS ${f.cvssScore.toFixed(1)}${f.cisaKev ? ' · KEV' : ''}${typeof f.epssScore === 'number' ? ` · EPSS ${Math.round(f.epssScore * 100)}%` : ''}) — ${f.solution}`
      ),
    });
  }

  return slides;
}

export async function runVulnerabilityAssessment(
  input: VulnerabilityAssessmentInput
): Promise<VulnerabilityAssessmentOutput> {
  if (input.userConfirmedAuthorization !== true) {
    throw new Error(
      'Autorisation explicite requise : confirmez que ce périmètre vous appartient ou que vous disposez d’une autorisation écrite (Loi n° 2008-11 au Sénégal).'
    );
  }

  const sourcesUsed = new Set<string>();
  let rawFindings: RawParsedVuln[] = [];
  let canonicalTarget = (input.target || '').trim();
  let effectiveMode: VulnerabilityAssessmentMode = input.mode;

  if (input.mode === 'passive_public') {
    if (!canonicalTarget) {
      throw new Error(
        'Indiquez un domaine public ou une adresse IP publique pour l’analyse passive de vulnérabilités.'
      );
    }
    const stripped = canonicalTarget
      .replace(/^https?:\/\//i, '')
      .split('/')[0]
      .replace(/\.$/, '')
      .trim();
    const isIp = net.isIP(stripped) !== 0;
    let resolvedIps: string[] = [];

    if (isIp) {
      if (isPrivateOrReservedIp(stripped)) {
        throw new Error(
          'Adresse IP privée, loopback ou réservée bloquée pour la collecte serveur. Pour une analyse de vulnérabilités interne (type Nessus/OpenVAS), importez un rapport .nessus, XML OpenVAS/GVM ou une liste de CVE/services en mode hors-ligne.'
        );
      }
      canonicalTarget = stripped;
      resolvedIps = [stripped];
    } else {
      const domain = normalizeAndValidateDomain(stripped);
      await assertPublicDnsResolution(domain);
      canonicalTarget = domain;
      const [a4, a6] = await Promise.all([
        dns.resolve4(domain).catch(() => [] as string[]),
        dns.resolve6(domain).catch(() => [] as string[]),
      ]);
      resolvedIps = [...a4, ...a6].filter((ip) => !isPrivateOrReservedIp(ip));
      sourcesUsed.add('DNS public');
    }

    const inspectIps = resolvedIps.slice(0, 3);
    const idbResults = await Promise.all(
      inspectIps.map(async (ip) => ({
        ip,
        data: await fetchJsonSafe<{
          ports?: number[];
          vulns?: string[];
          cpes?: string[];
        }>(`https://internetdb.shodan.io/${encodeURIComponent(ip)}`, 5000),
      }))
    );

    let hasInternetDb = false;
    for (const { ip, data } of idbResults) {
      if (!data) continue;
      hasInternetDb = true;
      for (const cve of (data.vulns ?? []).slice(0, 18)) {
        rawFindings.push({
          pluginOrOid: cve.toUpperCase(),
          title: `Vulnérabilité passive associée — ${cve.toUpperCase()}`,
          source: 'passive_index',
          cves: [cve.toUpperCase()],
          affectedAsset: ip,
          synopsis:
            'Référence CVE corrélée passivement via les bannières publiques indexées (à confirmer selon le niveau de correctif exact).',
          solution:
            'Vérifiez la version exacte du composant sur le serveur, appliquez les mises à jour de sécurité et limitez l’exposition réseau.',
        });
      }
      for (const port of (data.ports ?? []).slice(0, 12)) {
        const rule = PORT_SECURITY_KB[port] ?? getGenericPortRule(port);
        const calc = scoreFromCvssVector(rule.cvssVector);
        if (calc.severity === 'critique' || calc.severity === 'élevée' || port === 80) {
          rawFindings.push({
            pluginOrOid: `PORT-${port}`,
            title: `Surface réseau exposée — Port ${port}/tcp (${rule.service})`,
            source: 'passive_index',
            cvssScore: calc.score,
            cvssVector: calc.vector,
            severityHint: calc.severity,
            cves: [],
            cwe: extractCweFromText(rule.owasp),
            affectedAsset: `${ip}:${port}/tcp`,
            synopsis: rule.businessImpact,
            solution: rule.remediation,
          });
        }
      }
    }
    if (hasInternetDb) sourcesUsed.add('Index public passif (Shodan InternetDB)');

    if (!isIp) {
      const webAudit = await auditWebSecurityPosture(canonicalTarget, true).catch(() => null);
      if (webAudit?.finding?.details) {
        sourcesUsed.add('Posture web passive (HTTP/TLS/DNS)');
        const weakRaw = webAudit.finding.details.Faiblesses;
        const weakList = Array.isArray(weakRaw) ? weakRaw.map(String) : [];
        for (const w of weakList.slice(0, 8)) {
          const low = w.toLowerCase();
          const isHigh = low.includes('hsts') || low.includes('csp');
          const isMed = low.includes('clickjacking') || low.includes('nosniff') || low.includes('cookie');
          const vector = isHigh
            ? 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:L/I:L/A:N'
            : isMed
            ? 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:N/I:L/A:N'
            : 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:L/I:N/A:N';
          const calc = scoreFromCvssVector(vector);
          rawFindings.push({
            pluginOrOid: 'WEB-HDR',
            title: w.replace(/\.$/, ''),
            source: 'web_posture',
            cvssScore: calc.score,
            cvssVector: calc.vector,
            severityHint: calc.severity,
            cves: [],
            cwe: low.includes('csp') ? 'CWE-79' : low.includes('hsts') ? 'CWE-319' : 'CWE-284',
            affectedAsset: `https://${canonicalTarget}/`,
            synopsis:
              'Faiblesse de durcissement détectée passivement dans les en-têtes HTTP/TLS ou la zone DNS.',
            solution:
              'Configurez HSTS, CSP stricte, X-Frame-Options: DENY, X-Content-Type-Options: nosniff, Referrer-Policy, Permissions-Policy et masquez X-Powered-By.',
          });
        }
      }
    }
  } else {
    const raw = (input.rawImport || '').trim();
    if (!raw) {
      throw new Error(
        'Collez ou importez un fichier .nessus, XML OpenVAS/GVM, liste de CVE ou package.json pour lancer l’analyse approfondie.'
      );
    }

    // Auto-detect Nessus or OpenVAS XML format seamlessly
    if (
      input.mode === 'nessus_import' ||
      raw.includes('<NessusClientData') ||
      raw.includes('<ReportHost') ||
      raw.includes('<ReportItem')
    ) {
      rawFindings = parseNessusXml(raw);
      effectiveMode = 'nessus_import';
      sourcesUsed.add('Export Nessus (.nessus XML) — hors-ligne');
    } else if (
      input.mode === 'openvas_import' ||
      (raw.includes('<result') && (raw.includes('<nvt') || raw.includes('<threat>')))
    ) {
      rawFindings = parseOpenVasXml(raw);
      effectiveMode = 'openvas_import';
      sourcesUsed.add('Export OpenVAS / GVM (.xml) — hors-ligne');
    } else {
      rawFindings = parseCveOrSbomInput(raw, canonicalTarget || 'Périmètre importé');
      effectiveMode = 'cve_list_or_sbom';
      sourcesUsed.add('Inventaire CVE / SBOM / services — hors-ligne');
    }

    if (rawFindings.length === 0) {
      throw new Error(
        'Aucune vulnérabilité ou référence CVE/service exploitable trouvée dans le fichier fourni.'
      );
    }
    if (!canonicalTarget) {
      canonicalTarget =
        rawFindings[0]?.affectedAsset.split(':')[0].split(' ')[0] || 'périmètre-importé';
    }
  }

  // Deduplicate findings by (pluginOrOid || title) and merge affected assets
  const deduped = new Map<
    string,
    {
      raw: RawParsedVuln;
      assets: Set<string>;
      cves: Set<string>;
    }
  >();

  for (const rf of rawFindings) {
    const key = `${rf.pluginOrOid || ''}::${rf.title.toLowerCase()}`;
    let entry = deduped.get(key);
    if (!entry) {
      entry = {
        raw: rf,
        assets: new Set([rf.affectedAsset]),
        cves: new Set(rf.cves),
      };
      deduped.set(key, entry);
    } else {
      entry.assets.add(rf.affectedAsset);
      for (const c of rf.cves) entry.cves.add(c);
    }
  }

  const uniqueCves = Array.from(
    new Set(Array.from(deduped.values()).flatMap((d) => Array.from(d.cves)))
  ).slice(0, 25);

  // Enrich with real public defensive threat intelligence: EPSS + CISA KEV + NVD (top 8 CVEs to stay fast)
  const [epssMap, kevMap, nvdEntries] = await Promise.all([
    fetchEpssBatch(uniqueCves),
    uniqueCves.length > 0 ? loadCisaKevMap() : Promise.resolve(new Map<string, KevEntry>()),
    Promise.all(
      uniqueCves.slice(0, 6).map(async (cve) => ({
        cve,
        data: await fetchNvdCve(cve),
      }))
    ),
  ]);

  const nvdMap = new Map<string, NvdCveSummary>();
  for (const item of nvdEntries) {
    if (item.data) nvdMap.set(item.cve, item.data);
  }
  if (epssMap.size > 0) sourcesUsed.add('FIRST EPSS (probabilité d’exploitation 30j)');
  if (kevMap.size > 0 && uniqueCves.some((c) => kevMap.has(c))) {
    sourcesUsed.add('CISA KEV (vulnérabilités activement exploitées)');
  }
  if (nvdMap.size > 0) sourcesUsed.add('NIST NVD 2.0 (CVSS v3.1 & CWE)');

  const findings: VulnerabilityFinding[] = [];
  let idx = 1;
  for (const entry of deduped.values()) {
    const cveList = Array.from(entry.cves);
    const primaryCve = cveList[0];
    const nvd = primaryCve ? nvdMap.get(primaryCve) : undefined;
    let bestEpss: EpssItem | undefined;
    let kevMatch: KevEntry | undefined;
    for (const c of cveList) {
      const e = epssMap.get(c);
      if (e && (!bestEpss || e.epss > bestEpss.epss)) bestEpss = e;
      if (!kevMatch && kevMap.has(c)) kevMatch = kevMap.get(c);
    }

    const fallback = defaultCvssForSeverity(entry.raw.severityHint || 'moyenne');
    const cvssScore =
      typeof entry.raw.cvssScore === 'number' && entry.raw.cvssScore > 0
        ? entry.raw.cvssScore
        : typeof nvd?.cvssScore === 'number'
        ? nvd.cvssScore
        : fallback.score;
    const cvssVector =
      entry.raw.cvssVector || nvd?.cvssVector || fallback.vector;
    const severity = scoreToSeverity(cvssScore);
    const cwe = entry.raw.cwe || nvd?.cwe;
    const mapped = cwe ? CWE_OWASP_MAP[cwe] : undefined;

    const { priority, slaLabel, riskScore } = computePriorityAndSla({
      cvssScore,
      epssScore: bestEpss?.epss,
      cisaKev: Boolean(kevMatch),
    });

    findings.push({
      id: `V-${String(idx++).padStart(2, '0')}`,
      pluginOrOid: entry.raw.pluginOrOid,
      title: entry.raw.title,
      source: entry.raw.source,
      severity,
      priority,
      slaLabel,
      riskScore,
      cvssScore,
      cvssVector,
      epssScore: bestEpss?.epss,
      epssPercentile: bestEpss?.percentile,
      cisaKev: Boolean(kevMatch),
      kevDueDate: kevMatch?.dueDate,
      cves: cveList,
      cwe,
      owasp: mapped?.owasp,
      cisControl: mapped?.cis || 'CIS 7.3 (Gestion continue des vulnérabilités)',
      isoControl: mapped?.iso || 'ISO 27001 A.8.8 (Vulnérabilités techniques)',
      affectedAssets: Array.from(entry.assets).slice(0, 12),
      synopsis: nvd?.description || entry.raw.synopsis,
      solution: kevMatch?.requiredAction
        ? `${kevMatch.requiredAction} — ${entry.raw.solution}`
        : entry.raw.solution,
      evidenceSnippet: entry.raw.evidenceSnippet,
    });
  }

  // Sort by P0->P3, then riskScore desc, then CVSS desc
  const priorityOrder = { P0: 0, P1: 1, P2: 2, P3: 3 };
  findings.sort(
    (a, b) =>
      priorityOrder[a.priority] - priorityOrder[b.priority] ||
      b.riskScore - a.riskScore ||
      b.cvssScore - a.cvssScore
  );

  const countsBySeverity: Record<SecurityAuditSeverity, number> = {
    critique: 0,
    élevée: 0,
    moyenne: 0,
    faible: 0,
  };
  const countsByPriority: Record<'P0' | 'P1' | 'P2' | 'P3', number> = {
    P0: 0,
    P1: 0,
    P2: 0,
    P3: 0,
  };
  const affectedHostSet = new Set<string>();
  let kevCount = 0;
  let highEpssCount = 0;

  for (const f of findings) {
    countsBySeverity[f.severity]++;
    countsByPriority[f.priority]++;
    if (f.cisaKev) kevCount++;
    if (typeof f.epssScore === 'number' && f.epssScore >= 0.1) highEpssCount++;
    for (const a of f.affectedAssets) {
      affectedHostSet.add(a.split(':')[0].split(' ')[0]);
    }
  }

  const overallRiskLevel: SecurityAuditSeverity =
    countsBySeverity.critique > 0 || kevCount > 0
      ? 'critique'
      : countsBySeverity.élevée > 0
      ? 'élevée'
      : countsBySeverity.moyenne > 0
      ? 'moyenne'
      : 'faible';

  const globalExposureIndex = Math.min(
    100,
    countsByPriority.P0 * 28 +
      countsByPriority.P1 * 14 +
      countsByPriority.P2 * 5 +
      countsByPriority.P3 * 2
  );

  const compliance: VulnerabilityComplianceSummary[] = [
    {
      framework: 'Loi n° 2008-11 & 2008-12 (Sénégal)',
      status: countsBySeverity.critique > 0 ? 'critique' : countsBySeverity.élevée > 0 ? 'à_renforcer' : 'conforme',
      relatedCount: countsBySeverity.critique + countsBySeverity.élevée,
      note: 'Protection des systèmes d’information et des données personnelles contre les accès non autorisés.',
    },
    {
      framework: 'ISO/IEC 27001:2022 — A.8.8',
      status: countsByPriority.P0 > 0 ? 'critique' : countsByPriority.P1 > 0 ? 'à_renforcer' : 'conforme',
      relatedCount: findings.length,
      note: 'Gestion continue des vulnérabilités techniques et priorisation par SLA.',
    },
    {
      framework: 'CIS Controls v8 — Control 7',
      status: kevCount > 0 ? 'critique' : countsBySeverity.élevée > 0 ? 'à_renforcer' : 'conforme',
      relatedCount: uniqueCves.length,
      note: 'Correction prioritaire des failles KEV et scores EPSS élevés.',
    },
    {
      framework: 'OWASP Top 10 (2021)',
      status: findings.some((f) => f.owasp) ? 'à_renforcer' : 'conforme',
      relatedCount: findings.filter((f) => f.owasp).length,
      note: 'Durcissement applicatif, cryptographie, contrôle d’accès et dépendances.',
    },
  ];

  const summary =
    findings.length === 0
      ? `Aucune vulnérabilité connue ni exposition critique relevée passivement sur ${canonicalTarget}.`
      : `Analyse approfondie de ${canonicalTarget} : ${findings.length} constat(s) dédupliqué(s), ${uniqueCves.length} CVE unique(s), ${kevCount} CISA KEV et ${highEpssCount} EPSS ≥ 10 %. Priorités : P0 (${countsByPriority.P0}), P1 (${countsByPriority.P1}), P2 (${countsByPriority.P2}), P3 (${countsByPriority.P3}).`;

  const legalBasis =
    effectiveMode === 'passive_public'
      ? 'Analyse 100 % passive (sources publiques NVD, EPSS, CISA KEV, InternetDB et posture HTTP/TLS) avec autorisation explicite (Loi n° 2008-11 au Sénégal). Aucune sonde active intrusive émise.'
      : 'Analyse défensive 100 % hors-ligne d’un rapport ou inventaire autorisé (Nessus/OpenVAS/CVE/SBOM) enrichi par les bases publiques NVD, EPSS et CISA KEV. Zéro paquet envoyé vers la cible.';

  const report = buildSecurityAuditReport({
    title: `Analyse de vulnérabilités — ${canonicalTarget}`,
    target: canonicalTarget,
    auditType: 'passive_web',
    scope: `Triage défensif avancé (style Nessus / OpenVAS) — ${canonicalTarget}`,
    executiveSummary: summary,
    findings: findings.slice(0, 20).map((f) => ({
      title: `${f.title}${f.cisaKev ? ' [CISA KEV]' : ''}`,
      cvssVector: f.cvssVector,
      affectedComponent: f.affectedAssets.join(', '),
      owasp: f.owasp,
      stride: f.cwe === 'CWE-79' || f.cwe === 'CWE-89' ? 'T' : 'I',
      businessImpact: f.synopsis,
      rootCause: `${f.cwe ? `${f.cwe} · ` : ''}${f.cves.length > 0 ? f.cves.join(', ') : f.pluginOrOid || 'Configuration / service'}`,
      remediation: f.solution,
      remediationPriority: f.priority === 'P0' ? 'P0' : f.priority === 'P1' ? 'P1' : f.priority === 'P2' ? 'P2' : 'P3',
    })),
  });

  const assessment: VulnerabilityAssessmentResult = {
    id: `vuln-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    mode: effectiveMode,
    target: canonicalTarget,
    title: `Analyse de vulnérabilités — ${canonicalTarget}`,
    summary,
    legalBasis,
    overallRiskLevel,
    globalExposureIndex,
    countsBySeverity,
    countsByPriority,
    kevCount,
    highEpssCount,
    uniqueCvesCount: uniqueCves.length,
    affectedHostsCount: affectedHostSet.size,
    sourcesUsed: Array.from(sourcesUsed),
    findings,
    compliance,
    auditReport: report,
    createdAt: Date.now(),
  };

  let share: SharedResource | undefined;
  if (input.generateFiles !== false) {
    try {
      const slides = buildSlidesFromAssessment(assessment);
      const created = await createPresentationShare({
        title: `Vuln Assessment - ${canonicalTarget}`,
        subtitle: `Triage CVSS v3.1 / EPSS / CISA KEV · Risque ${overallRiskLevel.toUpperCase()}`,
        slides,
        customSlug: `vuln-${canonicalTarget.replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 28)}`,
      });
      share = created.resource;
      assessment.exportShare = share;
      report.exportShare = share;
    } catch {
      // Non-blocking export failure
    }
  }

  const finding: OsintFinding = {
    id: `vuln-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    target: canonicalTarget,
    kind: 'audit',
    summary: `${assessment.title} — P0:${countsByPriority.P0} · P1:${countsByPriority.P1} · KEV:${kevCount}`,
    details: {
      Mode: effectiveMode,
      Indice_exposition: `${globalExposureIndex}/100`,
      Constats_dedupliques: String(findings.length),
      CVE_uniques: String(uniqueCves.length),
      CISA_KEV: String(kevCount),
      EPSS_eleve: String(highEpssCount),
      Sources: Array.from(sourcesUsed).join(' · '),
    },
    timestamp: Date.now(),
  };

  return { assessment, report, finding, share };
}
