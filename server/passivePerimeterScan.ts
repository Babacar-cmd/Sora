import dns from 'node:dns/promises';
import net from 'node:net';
import type {
  OsintFinding,
  PassivePerimeterPortInfo,
  PassivePerimeterTelemetry,
  PresentationSlide,
  SecurityAuditReport,
  SecurityAuditSeverity,
  SharedResource,
} from '../src/types/sora.ts';
import {
  assertPublicDnsResolution,
  isPrivateOrReservedIp,
  normalizeAndValidateDomain,
} from './osintTools.ts';
import { auditWebSecurityPosture } from './securityAuditTools.ts';
import { buildSecurityAuditReport } from './securityAuditReport.ts';
import { createPresentationShare } from './shareStore.ts';

export interface DeclaredPortInput {
  port: number;
  service?: string;
  version?: string;
  note?: string;
}

export interface PortRule {
  service: string;
  cvssVector: string;
  owasp: string;
  stride: 'S' | 'T' | 'R' | 'I' | 'D' | 'E';
  businessImpact: string;
  rootCause: string;
  remediation: string;
  fixLabel: string;
  fixLanguage: string;
  fixCode: string;
}

export const PORT_SECURITY_KB: Record<number, PortRule> = {
  21: {
    service: 'FTP (non chiffré)',
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:L/A:N',
    owasp: 'A02:2021 Échecs cryptographiques / CWE-319',
    stride: 'I',
    businessImpact:
      'Les identifiants et fichiers transférés transitent en clair et peuvent être interceptés sur le réseau.',
    rootCause:
      'Exposition publique du protocole historique FTP dépourvu de chiffrement natif.',
    remediation:
      'Désactivez FTP, migrez vers SFTP (port 22 restreint par IP/VPN) ou FTPS (TLS 1.2+) et bloquez le port 21 au pare-feu.',
    fixLabel: 'Pare-feu UFW : bloquer FTP et autoriser uniquement SFTP via VPN',
    fixLanguage: 'bash',
    fixCode: `sudo ufw deny 21/tcp\nsudo ufw allow from 10.0.0.0/24 to any port 22 proto tcp\nsudo ufw reload`,
  },
  22: {
    service: 'SSH',
    cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:H',
    owasp: 'A07:2021 Authentification / CWE-307',
    stride: 'S',
    businessImpact:
      'Exposition directe de l’administration système aux tentatives automatisées de force brute et aux vulnérabilités OpenSSH.',
    rootCause:
      'Service SSH accessible depuis l’ensemble d’Internet sans restriction d’IP ni authentification forte dédiée.',
    remediation:
      'Restreignez SSH à une IP d’administration ou un VPN, désactivez la connexion root et les mots de passe (clés Ed25519 uniquement), et activez Fail2Ban.',
    fixLabel: 'Durcissement sshd_config',
    fixLanguage: 'text',
    fixCode: `PermitRootLogin no\nPasswordAuthentication no\nPubkeyAuthentication yes\nMaxAuthTries 3\nAllowUsers admin`,
  },
  23: {
    service: 'Telnet (non chiffré)',
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
    owasp: 'A02:2021 Échecs cryptographiques / CWE-319',
    stride: 'I',
    businessImpact:
      'Prise de contrôle administrative possible après interception en clair des identifiants et commandes.',
    rootCause:
      'Protocole Telnet obsolète laissé actif et exposé sur une interface publique.',
    remediation:
      'Coupez immédiatement le service Telnet, bloquez le port 23 et basculez exclusivement sur SSH durci.',
    fixLabel: 'Désactiver Telnet et bloquer le port 23',
    fixLanguage: 'bash',
    fixCode: `sudo systemctl disable --now telnet.socket\nsudo ufw deny 23/tcp`,
  },
  25: {
    service: 'SMTP',
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:L/A:N',
    owasp: 'A05:2021 Mauvaise configuration / CWE-297',
    stride: 'S',
    businessImpact:
      'Risque d’usurpation d’e-mails, d’abus de relais ouvert ou de fuite d’informations via les bannières serveur.',
    rootCause:
      'Serveur SMTP exposé publiquement à vérifier contre le relais ouvert et pour le support STARTTLS.',
    remediation:
      'Interdisez tout relais ouvert, imposez STARTTLS et authentification SMTP, et publiez SPF, DKIM et DMARC (p=quarantine/reject).',
    fixLabel: 'Enregistrements DNS e-mail recommandés',
    fixLanguage: 'text',
    fixCode: `_dmarc.domaine.tld. TXT "v=DMARC1; p=quarantine; rua=mailto:sec@domaine.tld; adkim=s; aspf=s"`,
  },
  80: {
    service: 'HTTP (non chiffré)',
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:L/I:L/A:N',
    owasp: 'A02:2021 Échecs cryptographiques / CWE-319',
    stride: 'T',
    businessImpact:
      'Interception ou modification du trafic si le serveur sert du contenu applicatif sans rediriger vers HTTPS.',
    rootCause:
      'Port 80 accessible pour maintenir la compatibilité ou renouveler les certificats ACME.',
    remediation:
      'Conservez uniquement une redirection 301/308 permanente vers HTTPS et activez l’en-tête HSTS sur le port 443.',
    fixLabel: 'Redirection Nginx HTTP vers HTTPS + HSTS',
    fixLanguage: 'nginx',
    fixCode: `server {\n  listen 80;\n  return 308 https://$host$request_uri;\n}`,
  },
  443: {
    service: 'HTTPS',
    cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:N/A:N',
    owasp: 'A05:2021 Mauvaise configuration / CWE-327',
    stride: 'I',
    businessImpact:
      'Surface web principale : une configuration TLS ancienne ou des en-têtes absents affaiblissent la protection des utilisateurs.',
    rootCause:
      'Port d’exposition normal nécessitant un durcissement continu TLS 1.2/1.3, HSTS, CSP et cookies sécurisés.',
    remediation:
      'Imposez TLS 1.2/1.3 uniquement, déployez HSTS, CSP stricte, X-Frame-Options: DENY, nosniff et Secure/HttpOnly sur les cookies.',
    fixLabel: 'En-têtes HTTP de sécurité recommandés',
    fixLanguage: 'nginx',
    fixCode: `add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;\nadd_header X-Content-Type-Options "nosniff" always;\nadd_header X-Frame-Options "DENY" always;\nadd_header Referrer-Policy "strict-origin-when-cross-origin" always;`,
  },
  445: {
    service: 'SMB / Windows File Sharing',
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
    owasp: 'A05:2021 Mauvaise configuration / CWE-284',
    stride: 'E',
    businessImpact:
      'Exposition critique aux rançongiciels, accès non autorisés aux partages fichiers et propagation latérale.',
    rootCause:
      'Port SMB exposé directement sur Internet au lieu d’être confiné au réseau interne ou VPN.',
    remediation:
      'Bloquez immédiatement TCP 445 en périphérie Internet, désactivez SMBv1 et imposez un VPN chiffré pour tout accès distant.',
    fixLabel: 'Bloquer SMB en périphérie',
    fixLanguage: 'bash',
    fixCode: `sudo ufw deny 445/tcp\nsudo ufw deny 139/tcp`,
  },
  2375: {
    service: 'Docker API (non chiffrée)',
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H',
    owasp: 'A05:2021 Mauvaise configuration / CWE-306',
    stride: 'E',
    businessImpact:
      'Compromission totale possible de l’hôte serveur et de tous ses conteneurs sans authentification.',
    rootCause:
      'Daemon Docker écoutant en TCP clair sur 0.0.0.0:2375 au lieu du socket Unix local ou mTLS.',
    remediation:
      'Coupez immédiatement le port 2375, liez Docker au socket Unix local et utilisez mTLS strict (port 2376 restreint) si l’accès distant est indispensable.',
    fixLabel: 'Restreindre Docker au socket local',
    fixLanguage: 'json',
    fixCode: `{\n  "hosts": ["unix:///var/run/docker.sock"]\n}`,
  },
  3306: {
    service: 'MySQL / MariaDB',
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
    owasp: 'A05:2021 Mauvaise configuration / CWE-284',
    stride: 'I',
    businessImpact:
      'Exposition directe de la base de données aux tentatives d’accès non autorisées, fuites de données personnelles et arrêts de service.',
    rootCause:
      'Service SGBD lié à 0.0.0.0 ou ouvert dans les règles du pare-feu public.',
    remediation:
      'Liez MySQL à 127.0.0.1 ou au réseau privé interne, bloquez le port 3306 depuis Internet et imposez TLS + moindre privilège.',
    fixLabel: 'Restreindre bind-address MySQL',
    fixLanguage: 'ini',
    fixCode: `[mysqld]\nbind-address = 127.0.0.1\nrequire_secure_transport = ON`,
  },
  3389: {
    service: 'RDP (Bureau à distance)',
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
    owasp: 'A07:2021 Authentification / CWE-287',
    stride: 'S',
    businessImpact:
      'Cible privilégiée pour les attaques par force brute et les ransomwares sur les serveurs Windows.',
    rootCause:
      'Service RDP accessible publiquement sans passerelle VPN ni authentification multifacteur.',
    remediation:
      'Fermez TCP 3389 vers Internet, imposez un VPN avec MFA ou une passerelle RDP sécurisée, activez NLA et maintenez le système à jour.',
    fixLabel: 'Règle pare-feu Windows (restreindre RDP au réseau VPN)',
    fixLanguage: 'powershell',
    fixCode: `Set-NetFirewallRule -DisplayName "Remote Desktop - User Mode (TCP-In)" -RemoteAddress 10.0.0.0/24`,
  },
  5432: {
    service: 'PostgreSQL',
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
    owasp: 'A05:2021 Mauvaise configuration / CWE-284',
    stride: 'I',
    businessImpact:
      'Risque élevé de fuite ou d’altération de la base applicative et d’exposition des données personnelles (Loi n° 2008-12).',
    rootCause:
      'Instance PostgreSQL écoutant sur une interface publique sans restriction réseau.',
    remediation:
      'Configurez listen_addresses = localhost (ou réseau VPC privé), restreignez pg_hba.conf avec scram-sha-256 et TLS obligatoire.',
    fixLabel: 'Durcissement PostgreSQL',
    fixLanguage: 'text',
    fixCode: `# postgresql.conf\nlisten_addresses = 'localhost'\nssl = on\n# pg_hba.conf\nhostssl all all 10.0.0.0/24 scram-sha-256`,
  },
  5900: {
    service: 'VNC',
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
    owasp: 'A02:2021 Échecs cryptographiques / CWE-319',
    stride: 'I',
    businessImpact:
      'Prise de contrôle graphique distante avec authentification faible et chiffrement souvent insuffisant.',
    rootCause:
      'Port VNC exposé directement sans tunnel SSH ni VPN.',
    remediation:
      'Bloquez le port 5900 sur Internet et n’autorisez VNC qu’au travers d’un tunnel SSH ou d’un VPN d’entreprise.',
    fixLabel: 'Bloquer VNC public',
    fixLanguage: 'bash',
    fixCode: `sudo ufw deny 5900/tcp`,
  },
  6379: {
    service: 'Redis',
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
    owasp: 'A05:2021 Mauvaise configuration / CWE-306',
    stride: 'E',
    businessImpact:
      'Accès possible aux sessions, caches ou files de tâches, et risque de compromission du serveur si Redis est sans authentification.',
    rootCause:
      'Instance Redis exposée publiquement en dehors du réseau privé.',
    remediation:
      'Liez Redis à 127.0.0.1, activez requirepass/ACL, TLS et renommez les commandes critiques.',
    fixLabel: 'Durcissement redis.conf',
    fixLanguage: 'text',
    fixCode: `bind 127.0.0.1 ::1\nprotected-mode yes\nrequirepass <MOT_DE_PASSE_FORT_GENERE>`,
  },
  9200: {
    service: 'Elasticsearch',
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:L/A:H',
    owasp: 'A01:2021 Contrôle d’accès / CWE-284',
    stride: 'I',
    businessImpact:
      'Exposition massive des index de recherche, journaux d’audit ou données métiers.',
    rootCause:
      'API HTTP Elasticsearch accessible sur Internet sans authentification ni réseau privé.',
    remediation:
      'Bloquez 9200 depuis Internet, activez l’authentification native (xpack.security.enabled: true) et TLS.',
    fixLabel: 'Restreindre Elasticsearch',
    fixLanguage: 'yaml',
    fixCode: `network.host: 127.0.0.1\nxpack.security.enabled: true\nxpack.security.http.ssl.enabled: true`,
  },
  27017: {
    service: 'MongoDB',
    cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
    owasp: 'A05:2021 Mauvaise configuration / CWE-306',
    stride: 'I',
    businessImpact:
      'Exfiltration ou suppression complète des collections en cas d’absence d’authentification ou de règle pare-feu.',
    rootCause:
      'Instance MongoDB liée à 0.0.0.0 sans contrôle d’accès réseau.',
    remediation:
      'Liez MongoDB à 127.0.0.1 ou au réseau interne, activez l’autorisation SCRAM-SHA-256 et TLS.',
    fixLabel: 'Durcissement mongod.conf',
    fixLanguage: 'yaml',
    fixCode: `net:\n  bindIp: 127.0.0.1\nsecurity:\n  authorization: enabled`,
  },
};

export function getGenericPortRule(port: number, serviceHint?: string): PortRule {
  const isHttpAlt = port === 8080 || port === 8000 || port === 8443 || port === 3000;
  return {
    service: serviceHint?.trim() || (isHttpAlt ? `Service Web (${port})` : `Port TCP ${port}`),
    cvssVector: isHttpAlt
      ? 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:L/A:N'
      : 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:L/A:N',
    owasp: 'A05:2021 Mauvaise configuration / CWE-200',
    stride: 'I',
    businessImpact:
      `Surface d’exposition réseau supplémentaire sur le port ${port}, susceptible de révéler des interfaces d’administration, API de développement ou versions logicielles.`,
    rootCause:
      `Service ou port ${port} détecté comme exposé publiquement sans confirmation qu’il soit requis pour les utilisateurs finaux.`,
    remediation:
      `Vérifiez la nécessité métier du port ${port}. S’il n’est pas indispensable publiquement, filtrez-le au pare-feu ou placez-le derrière un reverse-proxy HTTPS / VPN authentifié.`,
    fixLabel: `Restreindre le port ${port} si non public`,
    fixLanguage: 'bash',
    fixCode: `# Vérifier le processus puis restreindre le port si interne\nsudo ufw deny ${port}/tcp\nsudo ufw status numbered`,
  };
}

export function severityFromCvssVector(vector: string): SecurityAuditSeverity {
  if (vector.includes('C:H/I:H/A:H')) return 'critique';
  if (vector.includes('C:H/I:L') || vector.includes('C:H/I:H')) return 'élevée';
  if (vector.includes('C:L/I:L')) return 'moyenne';
  return 'faible';
}

function parseDeclaredPorts(raw: unknown): DeclaredPortInput[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<number>();
  const out: DeclaredPortInput[] = [];
  for (const item of raw) {
    let portNum = 0;
    let service: string | undefined;
    let version: string | undefined;
    let note: string | undefined;

    if (typeof item === 'number') {
      portNum = Math.round(item);
    } else if (typeof item === 'string') {
      const m = item.match(/^(\d{1,5})(?:[:/\s-]+(.+))?$/);
      if (m) {
        portNum = Number(m[1]);
        service = m[2]?.trim();
      }
    } else if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      portNum = Number(rec.port);
      if (typeof rec.service === 'string' && rec.service.trim()) {
        service = rec.service.trim().slice(0, 80);
      }
      if (typeof rec.version === 'string' && rec.version.trim()) {
        version = rec.version.trim().slice(0, 60);
      }
      if (typeof rec.note === 'string' && rec.note.trim()) {
        note = rec.note.trim().slice(0, 180);
      }
    }

    if (
      Number.isInteger(portNum) &&
      portNum >= 1 &&
      portNum <= 65535 &&
      !seen.has(portNum)
    ) {
      seen.add(portNum);
      out.push({ port: portNum, service, version, note });
      if (out.length >= 25) break;
    }
  }
  return out;
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 5500
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Sora-Passive-Perimeter-Audit/1.0',
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface InternetDbResponse {
  ip?: string;
  ports?: number[];
  cpes?: string[];
  hostnames?: string[];
  tags?: string[];
  vulns?: string[];
}

interface RdapIpResponse {
  name?: string;
  country?: string;
  handle?: string;
  cidr0_cidrs?: Array<{ v4prefix?: string; v6prefix?: string; length?: number }>;
  entities?: Array<{
    roles?: string[];
    vcardArray?: [string, Array<[string, Record<string, unknown>, string, string]>];
  }>;
}

function buildSlidesFromReport(
  report: SecurityAuditReport,
  telemetry: PassivePerimeterTelemetry
): PresentationSlide[] {
  const slides: PresentationSlide[] = [];

  // Slide 1: Executive Overview
  slides.push({
    title: `Synthèse exécutive — ${report.target}`,
    highlight: `Risque global : ${report.overallRiskLevel.toUpperCase()}`,
    bullets: [
      report.executiveSummary,
      `Répartition : ${report.summaryBySeverity.critique} critique(s), ${report.summaryBySeverity.élevée} élevée(s), ${report.summaryBySeverity.moyenne} moyenne(s), ${report.summaryBySeverity.faible} faible(s).`,
      telemetry.resolvedIps.length > 0
        ? `IP(s) publique(s) : ${telemetry.resolvedIps.slice(0, 4).join(', ')}.`
        : 'Aucune IP publique résolue.',
      telemetry.webPostureScore !== undefined
        ? `Score de posture web passive : ${telemetry.webPostureScore}/100 (${telemetry.webPostureGrade || ''}).`
        : 'Analyse fondée sur télémétrie passive publique et services déclarés.',
    ],
    speakerNotes: report.legalBasis,
  });

  // Slide 2: Passive Perimeter Telemetry
  const portSummary =
    telemetry.observedPorts.length > 0
      ? telemetry.observedPorts
          .slice(0, 8)
          .map(
            (p) =>
              `Port ${p.port} (${p.service}) — risque ${p.exposureRisk} [${
                p.source === 'passive_index' ? 'index passif' : 'déclaré'
              }]`
          )
      : ['Aucun port exposé détecté dans l’index passif public ou déclaré.'];

  slides.push({
    title: 'Inventaire passif (IP, ports, services & CVE)',
    highlight: telemetry.organization
      ? `Organisation : ${telemetry.organization}${telemetry.country ? ` (${telemetry.country})` : ''}`
      : `Type : ${telemetry.targetType === 'ip' ? 'Adresse IP publique' : 'Domaine public'}`,
    bullets: [
      ...portSummary.slice(0, 5),
      telemetry.cves.length > 0
        ? `Références CVE associées (index passif) : ${telemetry.cves.slice(0, 8).join(', ')}.`
        : 'Aucune CVE publique répertoriée dans la télémétrie passive consultée.',
      telemetry.reverseHostnames.length > 0
        ? `Noms d’hôtes PTR / associés : ${telemetry.reverseHostnames.slice(0, 4).join(', ')}.`
        : 'Aucun nom d’hôte inverse (PTR) public disponible.',
    ],
  });

  // Slides for top findings (grouped cleanly, max 5 findings slides)
  const topFindings = report.findings.slice(0, 10);
  for (let i = 0; i < topFindings.length; i += 2) {
    const chunk = topFindings.slice(i, i + 2);
    slides.push({
      title: `Constats détaillés (${chunk.map((c) => c.id).join(' & ')})`,
      highlight: chunk
        .map((c) => `${c.id}: ${c.severity.toUpperCase()} (CVSS ${c.cvssScore.toFixed(1)})`)
        .join('  ·  '),
      bullets: chunk.flatMap((c) => [
        `${c.id} — ${c.title} [${c.remediationPriority}] (${c.affectedComponent})`,
        `Impact : ${c.businessImpact}`,
        `Correctif : ${c.remediation}`,
      ]),
    });
  }

  // STRIDE Slide
  if (report.strideMatrix.length > 0) {
    slides.push({
      title: 'Modélisation des menaces (STRIDE)',
      bullets: report.strideMatrix
        .slice(0, 6)
        .map(
          (s) =>
            `${s.category} (${s.likelihood}) — ${s.threat} → Mitigation : ${s.mitigation}`
        ),
    });
  }

  // Remediation Roadmap Slide
  if (report.remediationRoadmap.length > 0) {
    slides.push({
      title: 'Plan de remédiation priorisé (P0 à P3)',
      highlight: 'Feuille de route défensive',
      bullets: report.remediationRoadmap.map(
        (step) =>
          `${step.priority} (${step.horizon}) : ${step.action}`
      ),
    });
  }

  // Legal & Closure Slide
  slides.push({
    title: 'Cadre légal, méthodologie & limites',
    bullets: [
      'Scan 100 % passif : aucun paquet intrusif ni scan TCP actif n’a été envoyé vers la cible.',
      'Respect de la Loi n° 2008-11 sur la cybercriminalité (Sénégal) et autorisation préalable requise.',
      'Les données publiques passives peuvent avoir un léger décalage : vérifiez les correctifs en interne.',
      'Recommandation : planifier un re-test défensif après application des actions P0 et P1.',
    ],
  });

  return slides;
}

export interface PassivePerimeterScanResult {
  report?: SecurityAuditReport;
  finding?: OsintFinding;
  share?: SharedResource;
  rawResult: Record<string, unknown>;
}

export async function runPassivePerimeterScan(options: {
  target: string;
  userConfirmedAuthorization: boolean;
  declaredPorts?: unknown;
  generateFiles?: boolean;
}): Promise<PassivePerimeterScanResult> {
  if (!options.userConfirmedAuthorization) {
    return {
      rawResult: {
        status: 'authorization_required',
        instruction:
          'Avant tout scan passif de périmètre, demande à Babacar de confirmer qu’il est propriétaire de cette IP/domaine ou dispose d’une autorisation explicite (Loi n° 2008-11).',
      },
    };
  }

  const rawTarget = (options.target || '').trim();
  if (!rawTarget) {
    throw new Error('Veuillez fournir une adresse IP publique ou un nom de domaine.');
  }

  // Strip URL scheme/path if user pasted a full URL
  let cleanedTarget = rawTarget;
  if (/^https?:\/\//i.test(cleanedTarget)) {
    try {
      cleanedTarget = new URL(cleanedTarget).hostname;
    } catch {
      throw new Error('Format de cible invalide.');
    }
  }
  cleanedTarget = cleanedTarget.replace(/\.$/, '');

  const ipFamily = net.isIP(cleanedTarget);
  let targetType: 'ip' | 'domain';
  let resolvedIps: string[] = [];
  let normalizedDomain: string | undefined;

  if (ipFamily !== 0) {
    targetType = 'ip';
    if (isPrivateOrReservedIp(cleanedTarget)) {
      throw new Error(
        'Les adresses IP privées, locales ou réservées sont bloquées par sécurité. Utilisez uniquement une adresse IP publique autorisée.'
      );
    }
    resolvedIps = [cleanedTarget];
  } else {
    targetType = 'domain';
    normalizedDomain = normalizeAndValidateDomain(cleanedTarget);
    const dnsRes = await assertPublicDnsResolution(normalizedDomain);
    resolvedIps = [...dnsRes.ipv4, ...dnsRes.ipv6];
  }

  const primaryIp = resolvedIps[0];
  const declaredPorts = parseDeclaredPorts(options.declaredPorts);

  // Run 100% passive lookups in parallel (zero probes sent to arbitrary ports)
  const [internetDb, ptrHosts, rdapIp, webPosture] = await Promise.all([
    primaryIp
      ? fetchJsonWithTimeout<InternetDbResponse>(
          `https://internetdb.shodan.io/${encodeURIComponent(primaryIp)}`,
          6000
        )
      : Promise.resolve(null),
    primaryIp
      ? dns.reverse(primaryIp).catch(() => [] as string[])
      : Promise.resolve([] as string[]),
    primaryIp
      ? fetchJsonWithTimeout<RdapIpResponse>(
          `https://rdap.org/ip/${encodeURIComponent(primaryIp)}`,
          5500
        )
      : Promise.resolve(null),
    normalizedDomain
      ? auditWebSecurityPosture(normalizedDomain, true).catch(() => null)
      : Promise.resolve(null),
  ]);

  const reverseHostnames = Array.from(
    new Set([
      ...ptrHosts,
      ...(Array.isArray(internetDb?.hostnames) ? internetDb.hostnames : []),
    ])
  ).slice(0, 12);

  const cves = Array.isArray(internetDb?.vulns)
    ? Array.from(new Set(internetDb.vulns)).slice(0, 20)
    : [];
  const cpes = Array.isArray(internetDb?.cpes)
    ? Array.from(new Set(internetDb.cpes)).slice(0, 15)
    : [];
  const tags = Array.isArray(internetDb?.tags)
    ? Array.from(new Set(internetDb.tags)).slice(0, 15)
    : [];

  let organization: string | undefined;
  let country: string | undefined;
  let cidr: string | undefined;
  if (rdapIp) {
    country = typeof rdapIp.country === 'string' ? rdapIp.country : undefined;
    const registrant = rdapIp.entities?.find((e) =>
      e.roles?.some((r) => r === 'registrant' || r === 'administrative')
    );
    const fn = registrant?.vcardArray?.[1]?.find((x) => x[0] === 'fn')?.[3];
    organization =
      (typeof fn === 'string' && fn.trim()) ||
      (typeof rdapIp.name === 'string' && rdapIp.name.trim()) ||
      undefined;
    const firstCidr = rdapIp.cidr0_cidrs?.[0];
    if (firstCidr?.v4prefix && typeof firstCidr.length === 'number') {
      cidr = `${firstCidr.v4prefix}/${firstCidr.length}`;
    } else if (firstCidr?.v6prefix && typeof firstCidr.length === 'number') {
      cidr = `${firstCidr.v6prefix}/${firstCidr.length}`;
    }
  }

  // Merge observed passive ports + owner-declared ports/services
  const portMap = new Map<number, PassivePerimeterPortInfo>();
  if (Array.isArray(internetDb?.ports)) {
    for (const p of internetDb.ports.slice(0, 30)) {
      if (!Number.isInteger(p) || p < 1 || p > 65535) continue;
      const rule = PORT_SECURITY_KB[p] ?? getGenericPortRule(p);
      portMap.set(p, {
        port: p,
        service: rule.service,
        source: 'passive_index',
        exposureRisk: severityFromCvssVector(rule.cvssVector),
      });
    }
  }
  for (const dp of declaredPorts) {
    const rule = PORT_SECURITY_KB[dp.port] ?? getGenericPortRule(dp.port, dp.service);
    const existing = portMap.get(dp.port);
    portMap.set(dp.port, {
      port: dp.port,
      service: dp.service || existing?.service || rule.service,
      source: existing ? existing.source : 'declared',
      exposureRisk: existing?.exposureRisk ?? severityFromCvssVector(rule.cvssVector),
      bannerOrNote: [dp.version, dp.note].filter(Boolean).join(' — ') || undefined,
    });
  }

  const observedPorts = Array.from(portMap.values()).sort(
    (a, b) => a.port - b.port
  );

  const webRaw = webPosture?.rawResult as
    | {
        postureScore?: number;
        grade?: string;
        weaknesses?: string[];
        recommendations?: string[];
        headers?: Record<string, string | null>;
      }
    | undefined;

  const telemetry: PassivePerimeterTelemetry = {
    targetType,
    resolvedIps,
    reverseHostnames,
    organization,
    country,
    cidr,
    observedPorts,
    cves,
    cpes,
    tags,
    passiveIndexStatus: internetDb
      ? observedPorts.some((p) => p.source === 'passive_index') || cves.length > 0
        ? 'ok'
        : 'no_data'
      : primaryIp
      ? 'unavailable'
      : 'no_data',
    webPostureScore:
      typeof webRaw?.postureScore === 'number' ? webRaw.postureScore : undefined,
    webPostureGrade:
      typeof webRaw?.grade === 'string' ? webRaw.grade : undefined,
    scannedAt: Date.now(),
  };

  // Convert telemetry into structured defensive findings with official CVSS v3.1
  const findingsInput: Array<Record<string, unknown>> = [];

  for (const p of observedPorts.slice(0, 14)) {
    const rule = PORT_SECURITY_KB[p.port] ?? getGenericPortRule(p.port, p.service);
    const extraNote = p.bannerOrNote ? ` (${p.bannerOrNote})` : '';
    findingsInput.push({
      title: `Exposition publique du port ${p.port} — ${p.service}${extraNote}`,
      cvssVector: rule.cvssVector,
      owasp: rule.owasp,
      stride: rule.stride,
      affectedComponent: `${cleanedTarget}:${p.port}`,
      businessImpact: rule.businessImpact,
      rootCause: rule.rootCause,
      remediation: rule.remediation,
      secureCodeFix: {
        label: rule.fixLabel,
        language: rule.fixLanguage,
        afterCode: rule.fixCode,
      },
    });
  }

  // Group CVEs observed passively into an actionable patching finding
  if (cves.length > 0) {
    findingsInput.push({
      title: `Vulnérabilités publiques (CVE) potentiellement associées (${cves.length})`,
      cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:L',
      owasp: 'A06:2021 Composants vulnérables et obsolètes / CWE-1104',
      stride: 'E',
      affectedComponent: `${cleanedTarget} (services indexés)`,
      businessImpact:
        'Des composants logiciels présentant des failles connues publiques exposent l’enceinte à des attaques automatisées si les correctifs n’ont pas été appliqués (possible rétroportage distributeur à confirmer en interne).',
      rootCause:
        `Télémétrie passive associée aux identifiants : ${cves.slice(0, 12).join(', ')}.`,
      remediation:
        'Confirmez la version exacte de chaque composant en interne, appliquez immédiatement les correctifs de sécurité de l’éditeur, redémarrez les services concernés et masquez les bannières de version.',
      remediationPriority: 'P0',
      secureCodeFix: {
        label: 'Mettre à jour les paquets système & redémarrer les services',
        language: 'bash',
        afterCode: `# Debian / Ubuntu\nsudo apt update && sudo apt upgrade -y\n# Vérifier les services en écoute en interne\nss -tulpn`,
      },
    });
  }

  // Include passive web posture weaknesses if target is a domain
  if (Array.isArray(webRaw?.weaknesses) && webRaw.weaknesses.length > 0) {
    webRaw.weaknesses.forEach((w, idx) => {
      const rec = webRaw.recommendations?.[idx] || 'Appliquer le durcissement HTTP recommandé.';
      const isHigh = /https inaccessible|hsts|csp/i.test(w);
      findingsInput.push({
        title: w,
        cvssVector: isHigh
          ? 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:L/I:L/A:N'
          : 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:L/I:N/A:N',
        owasp: 'A05:2021 Mauvaise configuration sécurité',
        stride: /dmarc/i.test(w) ? 'S' : 'I',
        affectedComponent: `https://${normalizedDomain || cleanedTarget}`,
        businessImpact:
          'Affaiblit la protection des visiteurs et de la session applicative face au détournement, à l’usurpation ou au XSS.',
        rootCause: 'En-tête de sécurité HTTP, attribut cookie ou enregistrement DNS de protection manquant.',
        remediation: rec,
      });
    });
  }

  // If no weaknesses were detected at all, record a low informational finding confirming clean posture
  if (findingsInput.length === 0) {
    findingsInput.push({
      title: 'Aucune exposition critique détectée dans les sources passives publiques',
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:H/UI:R/S:U/C:N/I:N/A:N',
      owasp: 'A05:2021 Suivi continu de posture',
      stride: 'I',
      affectedComponent: cleanedTarget,
      businessImpact:
        'Exposition externe faible selon la télémétrie passive publique consultée à cet instant.',
      rootCause:
        'Aucun port risqué, CVE publique ou en-tête critique manquant n’a été remonté passivement.',
      remediation:
        'Poursuivez la surveillance passive régulière, maintenez vos paquets à jour et effectuez des revues internes de configuration.',
      remediationPriority: 'P3',
    });
  }

  const strideMatrix = [
    {
      category: 'S' as const,
      targetAsset: cleanedTarget,
      threat: 'Usurpation d’identité administrative sur les ports d’administration ou messagerie (DNS sans DMARC).',
      likelihood:
        observedPorts.some((p) => p.port === 22 || p.port === 3389) ||
        webRaw?.weaknesses?.some((w) => /dmarc/i.test(w))
          ? ('élevée' as const)
          : ('moyenne' as const),
      mitigation: 'Authentification MFA / clés Ed25519, restriction VPN des accès admin et publication DMARC.',
    },
    {
      category: 'I' as const,
      targetAsset: `${cleanedTarget} (services & en-têtes)`,
      threat: 'Divulgation de versions logicielles, trafic non chiffré ou accès à une base exposée.',
      likelihood:
        observedPorts.some((p) => [21, 23, 3306, 5432, 6379, 9200, 27017].includes(p.port))
          ? ('élevée' as const)
          : ('moyenne' as const),
      mitigation: 'Fermer tout port interne au pare-feu, forcer TLS 1.2/1.3 et masquer Server / X-Powered-By.',
    },
    {
      category: 'D' as const,
      targetAsset: cleanedTarget,
      threat: 'Saturation des services exposés publiquement ou exploitation de failles connues de disponibilité.',
      likelihood: observedPorts.length > 3 ? ('moyenne' as const) : ('faible' as const),
      mitigation: 'Rate limiting en périphérie, CDN/WAF, supervision continue et mise à jour des services.',
    },
  ];

  const report = buildSecurityAuditReport({
    title: `Rapport de scan passif — ${cleanedTarget}`,
    target: cleanedTarget,
    auditType: 'web_passive',
    scope: `Scan 100 % passif de ${cleanedTarget}${
      resolvedIps.length > 0 ? ` (IP : ${resolvedIps.slice(0, 3).join(', ')})` : ''
    }${
      declaredPorts.length > 0
        ? ` + ${declaredPorts.length} port(s)/service(s) déclaré(s)`
        : ''
    }. Aucun scan actif intrusif envoyé.`,
    executiveSummary: `Inventaire passif de l’enceinte « ${cleanedTarget} » réalisé sans aucune sonde active intrusive : ${observedPorts.length} port(s)/service(s) recensé(s), ${cves.length} référence(s) CVE publique(s) associée(s)${
      typeof webRaw?.postureScore === 'number'
        ? ` et un score de posture web passive de ${webRaw.postureScore}/100`
        : ''
    }.`,
    findings: findingsInput,
    strideMatrix,
    authorizedScanPlan: [
      {
        phase: 'Validation interne du périmètre',
        objective: 'Corréler les ports et services relevés passivement avec la liste réelle en écoute sur l’hôte.',
        authorizedScopeRule: 'Vérification locale par l’administrateur système uniquement.',
        safeguards: ['Aucune charge envoyée sur le réseau externe', 'Sauvegarde des règles pare-feu avant modification'],
        expectedArtifacts: ['Sortie ss -tulpn interne', 'Inventaire des règles pare-feu'],
      },
      {
        phase: 'Remédiation & re-test passif',
        objective: 'Fermer les expositions non nécessaires, appliquer les correctifs CVE et valider les en-têtes HTTPS.',
        authorizedScopeRule: 'Fenêtre de maintenance validée en interne.',
        safeguards: ['Tester la continuité applicative après chaque fermeture de port', 'Vérifier l’accès admin de secours'],
        expectedArtifacts: ['Nouveau rapport de scan passif comparatif PDF/Word'],
      },
    ],
  });

  report.passiveTelemetry = telemetry;

  // Automatically generate downloadable PDF, Word (.docx) & PowerPoint (.pptx)
  let exportShare: SharedResource | undefined;
  if (options.generateFiles !== false) {
    try {
      const slides = buildSlidesFromReport(report, telemetry);
      const created = await createPresentationShare({
        title: `Audit passif — ${cleanedTarget}`,
        subtitle: `IP, ports, services & plan de remédiation · Risque ${report.overallRiskLevel.toUpperCase()}`,
        slides,
      });
      exportShare = created.resource;
      report.exportShare = exportShare;
    } catch {
      // Keep the interactive report card even if document export fails transiently
    }
  }

  const finding: OsintFinding = webPosture?.finding ?? {
    id: `pscan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    target: cleanedTarget,
    kind: 'audit',
    summary: `Scan passif de périmètre pour ${cleanedTarget} — ${observedPorts.length} port(s), ${cves.length} CVE, risque ${report.overallRiskLevel}`,
    details: {
      IPs_publiques: resolvedIps.length > 0 ? resolvedIps : ['Non résolue'],
      Organisation: organization || 'Non renseignée',
      Pays: country || 'Non renseigné',
      Ports_observes:
        observedPorts.length > 0
          ? observedPorts.map((p) => `${p.port}/${p.service} (${p.exposureRisk})`)
          : ['Aucun port public recensé'],
      CVE_associees: cves.length > 0 ? cves.slice(0, 10) : ['Aucune'],
      Risque_global: report.overallRiskLevel,
      Score_web:
        typeof webRaw?.postureScore === 'number'
          ? `${webRaw.postureScore}/100`
          : 'Non applicable (cible IP)',
    },
    timestamp: Date.now(),
  };

  return {
    report,
    finding,
    share: exportShare,
    rawResult: {
      status: 'completed',
      passiveOnly: true,
      target: cleanedTarget,
      targetType,
      resolvedIps,
      organization: organization ?? null,
      country: country ?? null,
      cidr: cidr ?? null,
      observedPortsCount: observedPorts.length,
      cvesCount: cves.length,
      overallRiskLevel: report.overallRiskLevel,
      summaryBySeverity: report.summaryBySeverity,
      webPostureScore: webRaw?.postureScore ?? null,
      downloads: exportShare
        ? {
            pdf: `${exportShare.rawUrl}?format=pdf`,
            word: `${exportShare.rawUrl}?format=docx`,
            powerpoint: `${exportShare.rawUrl}?format=pptx`,
            publicUrl: exportShare.publicUrl,
          }
        : null,
      instruction:
        'Le rapport complet de scan passif (IP, ports, services, CVE, scores CVSS v3.1 officiels et plan de remédiation) s’affiche dans la discussion avec les boutons de téléchargement directs PDF, Word (.docx) et PowerPoint (.pptx). Présente une synthèse concise et rappelle que le scan est 100 % passif (aucune sonde intrusive active).',
    },
  };
}
