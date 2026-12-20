import dns from 'node:dns/promises';
import net from 'node:net';
import type {
  AssetCartographyResult,
  AssetGraphEdge,
  AssetGraphNode,
  AssetNodeKind,
  AssetNodeSource,
  ImportedHostRecord,
  OsintFinding,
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
import {
  getGenericPortRule,
  PORT_SECURITY_KB,
  severityFromCvssVector,
} from './passivePerimeterScan.ts';
import { auditWebSecurityPosture } from './securityAuditTools.ts';
import { buildSecurityAuditReport } from './securityAuditReport.ts';
import { createPresentationShare } from './shareStore.ts';

export interface AssetCartographyInput {
  mode: 'passive_public' | 'offline_private_import';
  target?: string;
  rawImport?: string;
  declaredHosts?: unknown;
  userConfirmedAuthorization: boolean;
  generateFiles?: boolean;
}

export interface AssetCartographyOutput {
  cartography: AssetCartographyResult;
  report: SecurityAuditReport;
  finding: OsintFinding;
  share?: SharedResource;
}

interface InternetDbResponse {
  ip?: string;
  ports?: number[];
  hostnames?: string[];
  cpes?: string[];
  vulns?: string[];
  tags?: string[];
}

interface RdapIpResponse {
  name?: string;
  handle?: string;
  country?: string;
  cidr0_cidrs?: Array<{ v4prefix?: string; v6prefix?: string; length?: number }>;
  entities?: Array<{
    roles?: string[];
    vcardArray?: [string, Array<[string, Record<string, unknown>, string, unknown]>];
  }>;
}

class GraphBuilder {
  nodes = new Map<string, AssetGraphNode>();
  edges = new Map<string, AssetGraphEdge>();

  addNode(node: AssetGraphNode): string {
    if (!this.nodes.has(node.id)) {
      this.nodes.set(node.id, node);
    }
    return node.id;
  }

  addEdge(from: string, to: string, relation: string): void {
    if (!from || !to || from === to) return;
    if (!this.nodes.has(from) || !this.nodes.has(to)) return;
    const key = `${from}->${to}:${relation}`;
    if (!this.edges.has(key)) {
      this.edges.set(key, {
        id: `edge-${this.edges.size + 1}`,
        from,
        to,
        relation,
      });
    }
  }

  toArrays(): { nodes: AssetGraphNode[]; edges: AssetGraphEdge[] } {
    return {
      nodes: Array.from(this.nodes.values()),
      edges: Array.from(this.edges.values()),
    };
  }
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 5500
): Promise<{ ok: boolean; status: number; data: T | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Sora-Defensive-Cartography/1.0',
      },
    });
    if (!res.ok) {
      return { ok: false, status: res.status, data: null };
    }
    const data = (await res.json()) as T;
    return { ok: true, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  } finally {
    clearTimeout(timer);
  }
}

function extractRdapOrg(rdap: RdapIpResponse | null): string | undefined {
  if (!rdap) return undefined;
  if (rdap.name && typeof rdap.name === 'string') return rdap.name.trim();
  for (const entity of rdap.entities ?? []) {
    const rows = entity.vcardArray?.[1];
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      if (row[0] === 'fn' && typeof row[3] === 'string' && row[3].trim()) {
        return row[3].trim();
      }
    }
  }
  return undefined;
}

function extractRdapCidr(rdap: RdapIpResponse | null): string | undefined {
  if (!rdap) return undefined;
  const first = rdap.cidr0_cidrs?.[0];
  if (!first) return rdap.handle || undefined;
  const prefix = first.v4prefix || first.v6prefix;
  if (prefix && typeof first.length === 'number') {
    return `${prefix}/${first.length}`;
  }
  return rdap.handle || undefined;
}

/**
 * Passive Certificate Transparency lookup (crt.sh) for public authorized domains only.
 */
async function fetchCtSubdomains(domain: string): Promise<string[]> {
  const res = await fetchJsonWithTimeout<Array<{ name_value?: string }>>(
    `https://crt.sh/?q=%25.${encodeURIComponent(domain)}&output=json`,
    6500
  );
  if (!res.ok || !Array.isArray(res.data)) return [];
  const lowerDomain = domain.toLowerCase();
  const unique = new Set<string>();
  for (const entry of res.data) {
    if (typeof entry?.name_value !== 'string') continue;
    for (const rawLine of entry.name_value.split(/\r?\n/)) {
      const cleaned = rawLine
        .trim()
        .toLowerCase()
        .replace(/^\*\./, '')
        .replace(/\.$/, '');
      if (!cleaned || cleaned === lowerDomain) continue;
      if (
        cleaned.endsWith(`.${lowerDomain}`) &&
        /^[a-z0-9.-]+$/.test(cleaned) &&
        !cleaned.includes('..')
      ) {
        unique.add(cleaned);
        if (unique.size >= 36) break;
      }
    }
    if (unique.size >= 36) break;
  }
  return Array.from(unique).sort();
}

function decodeXmlAttr(val: string): string {
  return val
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
}

function extractXmlAttr(fragment: string, attrName: string): string | undefined {
  const re = new RegExp(`\\b${attrName}\\s*=\\s*"([^"]*)"`, 'i');
  const m = fragment.match(re);
  return m ? decodeXmlAttr(m[1]) : undefined;
}

/**
 * Pure offline parser for user-imported Nmap XML (-oX), Nmap grepable (-oG), JSON, or CSV/line lists.
 * Zero network packets are sent and zero commands are executed.
 */
export function parseOfflineInventory(rawInput: string): ImportedHostRecord[] {
  const text = rawInput.trim().slice(0, 200_000);
  if (!text) return [];

  // 1. Nmap XML format (<nmaprun> ... <host> ...)
  if (text.includes('<nmaprun') || text.includes('<host ') || text.includes('<host>')) {
    const hosts: ImportedHostRecord[] = [];
    const hostBlocks = text.match(/<host\b[\s\S]*?<\/host>/gi) ?? [];
    for (const block of hostBlocks.slice(0, 80)) {
      const addrMatches = [...block.matchAll(/<address\b([^>]*)\/?>/gi)];
      let ip: string | undefined;
      for (const m of addrMatches) {
        const type = extractXmlAttr(m[1], 'addrtype')?.toLowerCase();
        const addr = extractXmlAttr(m[1], 'addr');
        if (addr && (type === 'ipv4' || type === 'ipv6' || !ip)) {
          ip = addr;
          if (type === 'ipv4') break;
        }
      }
      const hostnameMatch = block.match(/<hostname\b([^>]*)\/?>/i);
      const hostname = hostnameMatch
        ? extractXmlAttr(hostnameMatch[1], 'name')
        : undefined;
      const osMatch = block.match(/<osmatch\b([^>]*)\/?>/i);
      const osHint = osMatch ? extractXmlAttr(osMatch[1], 'name') : undefined;

      const ports: ImportedHostRecord['ports'] = [];
      const portBlocks = block.match(/<port\b[\s\S]*?<\/port>/gi) ?? [];
      for (const pb of portBlocks.slice(0, 80)) {
        const headerMatch = pb.match(/<port\b([^>]*)>/i);
        if (!headerMatch) continue;
        const portId = Number(extractXmlAttr(headerMatch[1], 'portid'));
        if (!Number.isInteger(portId) || portId < 1 || portId > 65535) continue;
        const protoRaw = extractXmlAttr(headerMatch[1], 'protocol')?.toLowerCase();
        const protocol: 'tcp' | 'udp' = protoRaw === 'udp' ? 'udp' : 'tcp';

        const stateMatch = pb.match(/<state\b([^>]*)\/?>/i);
        const stateRaw = stateMatch
          ? extractXmlAttr(stateMatch[1], 'state')?.toLowerCase()
          : 'open';
        const state: 'open' | 'filtered' | 'closed' =
          stateRaw === 'closed'
            ? 'closed'
            : stateRaw === 'filtered'
            ? 'filtered'
            : 'open';
        if (state !== 'open') continue;

        const svcMatch = pb.match(/<service\b([^>]*)\/?>/i);
        const svcName = svcMatch ? extractXmlAttr(svcMatch[1], 'name') : undefined;
        const product = svcMatch ? extractXmlAttr(svcMatch[1], 'product') : undefined;
        const version = svcMatch ? extractXmlAttr(svcMatch[1], 'version') : undefined;
        ports.push({
          port: portId,
          protocol,
          service: svcName || PORT_SECURITY_KB[portId]?.service || `Port ${portId}`,
          product: product || undefined,
          version: version || undefined,
          state,
        });
      }

      if (ip || hostname || ports.length > 0) {
        hosts.push({ ip, hostname, osHint, ports });
      }
    }
    if (hosts.length > 0) return hosts;
  }

  // 2. JSON array/object
  if (text.startsWith('[') || text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text) as unknown;
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { hosts?: unknown[] }).hosts)
        ? (parsed as { hosts: unknown[] }).hosts
        : [parsed];
      const hosts = normalizeDeclaredHosts(list);
      if (hosts.length > 0) return hosts;
    } catch {
      // fall through to line-based parser
    }
  }

  // 3. Nmap grepable (-oG) format: Host: 192.168.1.10 (router.local) Ports: 22/open/tcp//ssh///, ...
  const hostMap = new Map<string, ImportedHostRecord>();
  const ensureHost = (ip?: string, hostname?: string): ImportedHostRecord => {
    const key = (ip || hostname || 'hote-declare').toLowerCase();
    let rec = hostMap.get(key);
    if (!rec) {
      rec = { ip, hostname, ports: [] };
      hostMap.set(key, rec);
    } else {
      if (ip && !rec.ip) rec.ip = ip;
      if (hostname && !rec.hostname) rec.hostname = hostname;
    }
    return rec;
  };

  for (const rawLine of text.split(/\r?\n/).slice(0, 300)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    // Grepable line
    const ogMatch = line.match(/^Host:\s+(\S+)\s*\(([^)]*)\).*?Ports:\s*(.+)$/i);
    if (ogMatch) {
      const ip = ogMatch[1].trim();
      const hn = ogMatch[2].trim() || undefined;
      const rec = ensureHost(ip, hn);
      for (const pTok of ogMatch[3].split(',')) {
        const parts = pTok.trim().split('/');
        const portNum = Number(parts[0]);
        const state = (parts[1] || '').toLowerCase();
        const proto = (parts[2] || 'tcp').toLowerCase() === 'udp' ? 'udp' : 'tcp';
        const svc = parts[4]?.trim() || '';
        const ver = parts[6]?.trim() || undefined;
        if (Number.isInteger(portNum) && portNum >= 1 && portNum <= 65535 && state === 'open') {
          rec.ports.push({
            port: portNum,
            protocol: proto,
            service: svc || PORT_SECURITY_KB[portNum]?.service || `Port ${portNum}`,
            version: ver || undefined,
            state: 'open',
          });
        }
      }
      continue;
    }

    // Simple CSV / text line: "192.168.1.10:22:ssh" or "srv.local,443,https,nginx 1.24" or "10.0.0.5 5432 postgresql"
    const csvParts = line.split(/[,;\t]+/).map((s) => s.trim()).filter(Boolean);
    if (csvParts.length >= 2 && /^\d{1,5}$/.test(csvParts[1])) {
      const hostTok = csvParts[0];
      const portNum = Number(csvParts[1]);
      if (portNum >= 1 && portNum <= 65535) {
        const isIp = net.isIP(hostTok) !== 0;
        const rec = ensureHost(isIp ? hostTok : undefined, isIp ? undefined : hostTok);
        rec.ports.push({
          port: portNum,
          protocol: 'tcp',
          service: csvParts[2] || PORT_SECURITY_KB[portNum]?.service || `Port ${portNum}`,
          version: csvParts[3] || undefined,
          state: 'open',
        });
      }
      continue;
    }

    const colonMatch = line.match(
      /^([a-zA-Z0-9.:_-]+)\s*[:\s]\s*(\d{1,5})(?:[/:,\s]+([^,\r\n]+))?$/
    );
    if (colonMatch) {
      const hostTok = colonMatch[1].trim();
      const portNum = Number(colonMatch[2]);
      if (portNum >= 1 && portNum <= 65535) {
        const isIp = net.isIP(hostTok) !== 0;
        const rec = ensureHost(isIp ? hostTok : undefined, isIp ? undefined : hostTok);
        rec.ports.push({
          port: portNum,
          protocol: 'tcp',
          service:
            colonMatch[3]?.trim() ||
            PORT_SECURITY_KB[portNum]?.service ||
            `Port ${portNum}`,
          state: 'open',
        });
      }
      continue;
    }

    // Bare IP or hostname line (host discovery only)
    if (net.isIP(line) !== 0) {
      ensureHost(line, undefined);
    } else if (/^[a-zA-Z0-9.-]+\.[a-zA-Z0-9-]{2,}$/.test(line)) {
      ensureHost(undefined, line);
    }
  }

  return Array.from(hostMap.values()).slice(0, 80);
}

function normalizeDeclaredHosts(raw: unknown): ImportedHostRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: ImportedHostRecord[] = [];
  for (const item of raw.slice(0, 80)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const ip =
      typeof rec.ip === 'string' && rec.ip.trim() ? rec.ip.trim().slice(0, 64) : undefined;
    const hostname =
      typeof rec.hostname === 'string' && rec.hostname.trim()
        ? rec.hostname.trim().slice(0, 120)
        : undefined;
    const osHint =
      typeof rec.osHint === 'string' && rec.osHint.trim()
        ? rec.osHint.trim().slice(0, 80)
        : undefined;
    const rawPorts = Array.isArray(rec.ports) ? rec.ports : [];
    const ports: ImportedHostRecord['ports'] = [];
    for (const pItem of rawPorts.slice(0, 80)) {
      if (typeof pItem === 'number') {
        const p = Math.round(pItem);
        if (p >= 1 && p <= 65535) {
          ports.push({
            port: p,
            protocol: 'tcp',
            service: PORT_SECURITY_KB[p]?.service || `Port ${p}`,
            state: 'open',
          });
        }
      } else if (pItem && typeof pItem === 'object') {
        const pr = pItem as Record<string, unknown>;
        const p = Number(pr.port);
        if (!Number.isInteger(p) || p < 1 || p > 65535) continue;
        const protocol: 'tcp' | 'udp' =
          String(pr.protocol || '').toLowerCase() === 'udp' ? 'udp' : 'tcp';
        const service =
          typeof pr.service === 'string' && pr.service.trim()
            ? pr.service.trim().slice(0, 80)
            : PORT_SECURITY_KB[p]?.service || `Port ${p}`;
        ports.push({
          port: p,
          protocol,
          service,
          product:
            typeof pr.product === 'string' && pr.product.trim()
              ? pr.product.trim().slice(0, 80)
              : undefined,
          version:
            typeof pr.version === 'string' && pr.version.trim()
              ? pr.version.trim().slice(0, 80)
              : undefined,
          state: 'open',
        });
      }
    }
    if (ip || hostname || ports.length > 0) {
      out.push({ ip, hostname, osHint, ports });
    }
  }
  return out;
}

function buildSlidesFromCartography(
  cartography: AssetCartographyResult,
  report: SecurityAuditReport
): PresentationSlide[] {
  const slides: PresentationSlide[] = [];

  slides.push({
    title: cartography.title,
    highlight: `${cartography.target} · ${
      cartography.mode === 'offline_private_import'
        ? 'Analyse hors-ligne (périmètre privé importé)'
        : 'Cartographie passive (sources publiques)'
    } · Risque global : ${report.overallRiskLevel.toUpperCase()}`,
    bullets: [
      `Nœuds cartographiés : ${cartography.nodes.length} · Relations : ${cartography.edges.length}`,
      `Adresses IP : ${cartography.resolvedIps.length} · Services observés : ${cartography.servicesCount}`,
      `Répartition : Critique (${report.summaryBySeverity.critique}) · Élevée (${report.summaryBySeverity.élevée}) · Moyenne (${report.summaryBySeverity.moyenne}) · Faible (${report.summaryBySeverity.faible})`,
    ],
  });

  slides.push({
    title: 'Synthèse de la cartographie & cadre légal',
    bullets: [
      cartography.summary,
      `Sources utilisées : ${cartography.sourcesUsed.join(', ')}.`,
      cartography.subdomains.length > 0
        ? `Sous-domaines découverts passivement (${cartography.subdomains.length}) : ${cartography.subdomains.slice(0, 10).join(', ')}${cartography.subdomains.length > 10 ? '…' : ''}`
        : 'Aucun sous-domaine additionnel signalé.',
      cartography.legalBasis,
    ],
  });

  if (report.findings.length > 0) {
    const chunkSize = 5;
    for (let i = 0; i < Math.min(report.findings.length, 15); i += chunkSize) {
      const slice = report.findings.slice(i, i + chunkSize);
      slides.push({
        title: `Constats CVSS v3.1 (${i + 1}–${i + slice.length})`,
        bullets: slice.map(
          (f) =>
            `${f.id} [${f.severity.toUpperCase()} · CVSS ${f.cvssScore.toFixed(1)}] ${f.title} — ${f.remediation}`
        ),
      });
    }
  }

  if (report.remediationRoadmap.length > 0) {
    slides.push({
      title: 'Plan de remédiation priorisé',
      bullets: report.remediationRoadmap.slice(0, 8).map(
        (r) => `${r.priority} (${r.horizon}) : ${r.action}`
      ),
    });
  }

  return slides;
}

export async function runAssetCartography(
  input: AssetCartographyInput
): Promise<AssetCartographyOutput> {
  if (input.userConfirmedAuthorization !== true) {
    throw new Error(
      'Autorisation explicite requise : confirmez que ce périmètre vous appartient ou que vous disposez d’une autorisation écrite (Loi n° 2008-11 au Sénégal).'
    );
  }

  const graph = new GraphBuilder();
  const sourcesUsed = new Set<string>();
  const resolvedIps = new Set<string>();
  const subdomains = new Set<string>();
  const cveSet = new Set<string>();
  const findingsInput: Array<{
    title: string;
    cvssVector: string;
    affectedComponent: string;
    owasp?: string;
    stride?: 'S' | 'T' | 'R' | 'I' | 'D' | 'E';
    businessImpact: string;
    rootCause: string;
    remediation: string;
    remediationPriority: 'P1' | 'P2' | 'P3';
    secureCodeFix?: {
      label: string;
      language: string;
      afterCode: string;
    };
  }> = [];

  let totalServicesCount = 0;
  let canonicalTarget = (input.target || '').trim();
  let mode = input.mode;

  if (mode === 'offline_private_import') {
    // STRICTLY OFFLINE — zero outbound network requests!
    const parsedFromText =
      typeof input.rawImport === 'string' && input.rawImport.trim()
        ? parseOfflineInventory(input.rawImport)
        : [];
    const parsedFromStructured = normalizeDeclaredHosts(input.declaredHosts);
    const hosts = [...parsedFromStructured, ...parsedFromText].slice(0, 80);

    if (hosts.length === 0) {
      throw new Error(
        'Aucune donnée d’inventaire exploitable. Collez un export Nmap XML (-oX), grepable (-oG), JSON ou une liste « ip:port:service » (analyse 100 % hors-ligne).'
      );
    }

    if (!canonicalTarget) {
      canonicalTarget =
        hosts[0]?.hostname || hosts[0]?.ip || 'périmètre-privé-importé';
    }
    sourcesUsed.add('Import hors-ligne autorisé (aucun paquet envoyé)');

    const rootId = graph.addNode({
      id: `root:${canonicalTarget}`,
      label: canonicalTarget,
      kind: 'root',
      detail: `Périmètre privé importé (${hosts.length} hôte(s))`,
      source: 'nmap_import',
    });

    const seenPortFinding = new Set<number>();

    for (const host of hosts) {
      const hostLabel = host.ip || host.hostname || 'hote';
      const hostId = graph.addNode({
        id: `ip:${hostLabel}`,
        label: hostLabel,
        kind: 'ip',
        detail: [
          host.ip && isPrivateOrReservedIp(host.ip) ? 'IP privée / interne' : undefined,
          host.osHint ? `OS : ${host.osHint}` : undefined,
        ]
          .filter(Boolean)
          .join(' · ') || 'Hôte importé hors-ligne',
        source: 'nmap_import',
      });
      if (host.ip) resolvedIps.add(host.ip);
      graph.addEdge(rootId, hostId, 'contient');

      if (host.hostname && host.hostname !== hostLabel) {
        const hnId = graph.addNode({
          id: `hn:${host.hostname.toLowerCase()}`,
          label: host.hostname,
          kind: 'hostname',
          detail: 'Nom d’hôte interne importé',
          source: 'nmap_import',
        });
        graph.addEdge(hostId, hnId, 'résout vers');
      }

      for (const p of host.ports) {
        totalServicesCount++;
        const rule = PORT_SECURITY_KB[p.port] ?? getGenericPortRule(p.port, p.service);
        const risk = severityFromCvssVector(rule.cvssVector);
        const svcDetail = [
          `${p.port}/${p.protocol}`,
          p.product,
          p.version,
        ]
          .filter(Boolean)
          .join(' · ');
        const svcId = graph.addNode({
          id: `svc:${hostLabel}:${p.port}:${p.protocol}`,
          label: `${p.port}/${p.protocol} ${p.service || rule.service}`,
          kind: 'service',
          detail: svcDetail,
          risk,
          source: 'nmap_import',
        });
        graph.addEdge(hostId, svcId, 'expose');

        if (!seenPortFinding.has(p.port) && findingsInput.length < 18) {
          seenPortFinding.add(p.port);
          const priority: 'P1' | 'P2' | 'P3' =
            risk === 'critique' ? 'P1' : risk === 'élevée' ? 'P2' : 'P3';
          const isInternalHost = host.ip ? isPrivateOrReservedIp(host.ip) : true;
          findingsInput.push({
            title: `Service interne exposé — Port ${p.port}/${p.protocol} (${p.service || rule.service})`,
            cvssVector: rule.cvssVector,
            affectedComponent: `${hostLabel}:${p.port}/${p.protocol}${p.version ? ` (${p.product || ''} ${p.version})` : ''}`,
            owasp: rule.owasp,
            stride: rule.stride,
            businessImpact: isInternalHost
              ? `Sur un réseau interne, ce service augmente le risque de mouvement latéral : ${rule.businessImpact}`
              : rule.businessImpact,
            rootCause: rule.rootCause,
            remediation: rule.remediation,
            remediationPriority: priority,
            secureCodeFix: {
              label: rule.fixLabel,
              language: rule.fixLanguage,
              afterCode: rule.fixCode,
            },
          });
        }
      }
    }
  } else {
    // STRICTLY PASSIVE PUBLIC CARTOGRAPHY (anti-SSRF enforced!)
    if (!canonicalTarget) {
      throw new Error(
        'Indiquez un nom de domaine public ou une adresse IP publique à cartographier passivement.'
      );
    }

    const stripped = canonicalTarget
      .replace(/^https?:\/\//i, '')
      .split('/')[0]
      .replace(/\.$/, '')
      .trim();
    const isIp = net.isIP(stripped) !== 0;

    if (isIp) {
      if (isPrivateOrReservedIp(stripped)) {
        throw new Error(
          'Adresse IP privée, loopback ou réservée bloquée pour le scan serveur. Pour cartographier votre réseau privé, utilisez le mode « Import hors-ligne (Nmap XML / CSV / JSON) » : Sora analysera votre fichier sans envoyer aucun paquet réseau.'
        );
      }
      canonicalTarget = stripped;
      resolvedIps.add(stripped);
    } else {
      const domain = normalizeAndValidateDomain(stripped);
      await assertPublicDnsResolution(domain);
      canonicalTarget = domain;
    }

    const rootNodeId = graph.addNode({
      id: `root:${canonicalTarget}`,
      label: canonicalTarget,
      kind: 'root',
      detail: isIp ? 'Adresse IP publique' : 'Domaine public autorisé',
      source: 'dns',
    });

    // Passive DNS & CT logs for domains
    const [ctSubs, a4, a6, nsRecords, mxRecords, webAudit] = await Promise.all([
      isIp ? Promise.resolve([]) : fetchCtSubdomains(canonicalTarget),
      isIp
        ? Promise.resolve([canonicalTarget])
        : dns.resolve4(canonicalTarget).catch(() => [] as string[]),
      isIp
        ? Promise.resolve([])
        : dns.resolve6(canonicalTarget).catch(() => [] as string[]),
      isIp
        ? Promise.resolve([])
        : dns.resolveNs(canonicalTarget).catch(() => [] as string[]),
      isIp
        ? Promise.resolve([])
        : dns.resolveMx(canonicalTarget).catch(() => [] as Array<{ exchange: string; priority: number }>),
      isIp
        ? Promise.resolve(null)
        : auditWebSecurityPosture(canonicalTarget, true).catch(() => null),
    ]);

    if (!isIp) sourcesUsed.add('DNS public');
    if (ctSubs.length > 0) sourcesUsed.add('Certificate Transparency (crt.sh)');
    if (webAudit) sourcesUsed.add('Posture web passive (en-têtes HTTP/TLS)');

    for (const ip of [...a4, ...a6]) {
      if (isPrivateOrReservedIp(ip)) continue;
      resolvedIps.add(ip);
      const ipId = graph.addNode({
        id: `ip:${ip}`,
        label: ip,
        kind: 'ip',
        detail: 'IP publique résolue',
        source: 'dns',
      });
      graph.addEdge(rootNodeId, ipId, 'résout vers');
    }

    for (const ns of nsRecords.slice(0, 8)) {
      const nsId = graph.addNode({
        id: `ns:${ns.toLowerCase()}`,
        label: ns,
        kind: 'dns_ns',
        detail: 'Serveur de noms (NS)',
        source: 'dns',
      });
      graph.addEdge(rootNodeId, nsId, 'NS');
    }

    for (const mx of mxRecords.slice(0, 6)) {
      const mxId = graph.addNode({
        id: `mx:${mx.exchange.toLowerCase()}`,
        label: mx.exchange,
        kind: 'dns_mx',
        detail: `Serveur e-mail (MX priorité ${mx.priority})`,
        source: 'dns',
      });
      graph.addEdge(rootNodeId, mxId, 'MX');
    }

    for (const sub of ctSubs.slice(0, 28)) {
      subdomains.add(sub);
      const subId = graph.addNode({
        id: `sub:${sub}`,
        label: sub,
        kind: 'subdomain',
        detail: 'Sous-domaine public (logs CT)',
        source: 'ct_logs',
      });
      graph.addEdge(rootNodeId, subId, 'certificat CT');
    }

    // Passive Shodan InternetDB + RDAP + rDNS on up to 4 public IPs
    const ipsToInspect = Array.from(resolvedIps).slice(0, 4);
    const seenPortFinding = new Set<number>();

    const ipEnrichments = await Promise.all(
      ipsToInspect.map(async (ip) => {
        const [ptrs, internetDb, rdap] = await Promise.all([
          dns.reverse(ip).catch(() => [] as string[]),
          fetchJsonWithTimeout<InternetDbResponse>(
            `https://internetdb.shodan.io/${encodeURIComponent(ip)}`,
            5000
          ),
          fetchJsonWithTimeout<RdapIpResponse>(
            `https://rdap.org/ip/${encodeURIComponent(ip)}`,
            5000
          ),
        ]);
        return { ip, ptrs, internetDb, rdap };
      })
    );

    let usedInternetDb = false;
    let usedRdap = false;
    let usedRdns = false;

    for (const { ip, ptrs, internetDb, rdap } of ipEnrichments) {
      const ipId = `ip:${ip}`;
      if (ptrs.length > 0) usedRdns = true;
      for (const ptr of ptrs.slice(0, 3)) {
        const hnId = graph.addNode({
          id: `ptr:${ptr.toLowerCase()}`,
          label: ptr,
          kind: 'hostname',
          detail: 'DNS inverse (PTR)',
          source: 'rdns',
        });
        graph.addEdge(ipId, hnId, 'PTR');
      }

      if (rdap.ok && rdap.data) {
        usedRdap = true;
        const org = extractRdapOrg(rdap.data);
        const cidr = extractRdapCidr(rdap.data);
        if (org) {
          const orgId = graph.addNode({
            id: `org:${org.toLowerCase()}`,
            label: org,
            kind: 'asn_org',
            detail: rdap.data.country ? `Pays : ${rdap.data.country}` : 'Organisation RDAP',
            source: 'rdap',
          });
          graph.addEdge(ipId, orgId, 'hébergé par');
        }
        if (cidr) {
          const cidrId = graph.addNode({
            id: `cidr:${cidr}`,
            label: cidr,
            kind: 'cidr',
            detail: 'Bloc IP annoncé (RDAP)',
            source: 'rdap',
          });
          graph.addEdge(ipId, cidrId, 'appartient à');
        }
      }

      if (internetDb.ok && internetDb.data) {
        usedInternetDb = true;
        for (const hn of (internetDb.data.hostnames ?? []).slice(0, 5)) {
          const hnId = graph.addNode({
            id: `hn:${hn.toLowerCase()}`,
            label: hn,
            kind: 'hostname',
            detail: 'Nom d’hôte (index passif)',
            source: 'passive_index',
          });
          graph.addEdge(ipId, hnId, 'associé à');
        }

        for (const port of (internetDb.data.ports ?? []).slice(0, 24)) {
          totalServicesCount++;
          const rule = PORT_SECURITY_KB[port] ?? getGenericPortRule(port);
          const risk = severityFromCvssVector(rule.cvssVector);
          const svcId = graph.addNode({
            id: `svc:${ip}:${port}:tcp`,
            label: `${port}/tcp ${rule.service}`,
            kind: 'service',
            detail: 'Port exposé (index public passif)',
            risk,
            source: 'passive_index',
          });
          graph.addEdge(ipId, svcId, 'expose');

          if (!seenPortFinding.has(port) && findingsInput.length < 16) {
            seenPortFinding.add(port);
            const priority: 'P1' | 'P2' | 'P3' =
              risk === 'critique' ? 'P1' : risk === 'élevée' ? 'P2' : 'P3';
            findingsInput.push({
              title: `Port ouvert détecté passivement — ${port}/tcp (${rule.service})`,
              cvssVector: rule.cvssVector,
              affectedComponent: `${ip}:${port}/tcp`,
              owasp: rule.owasp,
              stride: rule.stride,
              businessImpact: rule.businessImpact,
              rootCause: rule.rootCause,
              remediation: rule.remediation,
              remediationPriority: priority,
              secureCodeFix: {
                label: rule.fixLabel,
                language: rule.fixLanguage,
                afterCode: rule.fixCode,
              },
            });
          }
        }

        for (const cve of (internetDb.data.vulns ?? []).slice(0, 10)) {
          cveSet.add(cve);
          const cveId = graph.addNode({
            id: `cve:${cve}`,
            label: cve,
            kind: 'cve',
            detail: 'CVE signalée par index passif (à vérifier selon version patchée)',
            risk: 'élevée',
            source: 'passive_index',
          });
          graph.addEdge(ipId, cveId, 'vuln. potentielle');
        }
      }
    }

    if (usedInternetDb) sourcesUsed.add('Index public passif (Shodan InternetDB)');
    if (usedRdap) sourcesUsed.add('RDAP (propriété IP & CIDR)');
    if (usedRdns) sourcesUsed.add('DNS inverse (PTR)');

    if (webAudit?.finding?.details) {
      const scoreVal = String(webAudit.finding.details.Score_posture || '');
      const weakRaw = webAudit.finding.details.Faiblesses;
      const weakList = Array.isArray(weakRaw) ? weakRaw.map(String) : [];
      for (const w of weakList.slice(0, 6)) {
        const lower = w.toLowerCase();
        const isHigh = lower.includes('hsts') || lower.includes('csp');
        const isMed = lower.includes('clickjacking') || lower.includes('nosniff');
        findingsInput.push({
          title: w.replace(/\.$/, ''),
          cvssVector: isHigh
            ? 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:L/I:L/A:N'
            : isMed
            ? 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:N/I:L/A:N'
            : 'CVSS:3.1/AV:N/AC:H/PR:N/UI:R/S:U/C:L/I:N/A:N',
          affectedComponent: `https://${canonicalTarget}/ (${scoreVal || 'posture web'})`,
          owasp: 'A05:2021 Mauvaise configuration de sécurité',
          stride: isHigh ? 'T' : 'I',
          businessImpact:
            'Réduit la défense en profondeur côté navigateur et expose davantage les utilisateurs aux interceptions ou injections.',
          rootCause: 'En-tête ou durcissement HTTP absent sur la réponse principale.',
          remediation:
            'Déployez les en-têtes recommandés (HSTS, CSP stricte, X-Frame-Options: DENY, nosniff, Referrer-Policy, Permissions-Policy) et supprimez X-Powered-By.',
          remediationPriority: isHigh ? 'P1' : isMed ? 'P2' : 'P3',
        });
      }
    }
  }

  if (cveSet.size > 0) {
    const sample = Array.from(cveSet).slice(0, 12).join(', ');
    findingsInput.unshift({
      title: `CVE potentielles associées à l’empreinte passive (${cveSet.size})`,
      cvssVector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:N',
      affectedComponent: canonicalTarget,
      owasp: 'A06:2021 Composants vulnérables et obsolètes',
      stride: 'E',
      businessImpact:
        'Un service associé à des CVE publiques peut exposer l’infrastructure si les correctifs (backports) ne sont pas appliqués.',
      rootCause: `Bannières / versions corrélées par l’index public passif : ${sample}.`,
      remediation:
        'Vérifiez les versions exactes côté serveur (hors-ligne), appliquez les mises à jour de sécurité et supprimez les bannières inutiles.',
      remediationPriority: 'P1',
    });
  }

  const { nodes, edges } = graph.toArrays();

  const summary =
    mode === 'offline_private_import'
      ? `Cartographie hors-ligne de ${canonicalTarget} (${nodes.length} entités, ${edges.length} relations, ${totalServicesCount} service(s) importé(s)). Aucun paquet réseau n’a été envoyé depuis le serveur.`
      : `Cartographie 100 % passive de ${canonicalTarget} : ${nodes.length} entités, ${edges.length} relations, ${resolvedIps.size} IP publique(s), ${subdomains.size} sous-domaine(s) CT et ${totalServicesCount} service(s) observé(s).`;

  const legalBasis =
    mode === 'offline_private_import'
      ? 'Analyse 100 % hors-ligne effectuée à partir d’un inventaire fourni par le propriétaire autorisé (Loi n° 2008-11 au Sénégal). Zéro sonde active émise.'
      : 'Cartographie 100 % passive réalisée uniquement à partir de sources publiques (DNS, rDNS, CT logs, RDAP, index public InternetDB, en-têtes HTTP) avec autorisation explicite (Loi n° 2008-11 au Sénégal).';

  const report = buildSecurityAuditReport({
    title: `Cartographie défensive — ${canonicalTarget}`,
    target: canonicalTarget,
    auditType: 'passive_web',
    scope:
      mode === 'offline_private_import'
        ? `Import hors-ligne autorisé (${canonicalTarget}) : topologie interne, services et risques CVSS v3.1`
        : `Périmètre public autorisé (${canonicalTarget}) : DNS, sous-domaines CT, IPs, RDAP, ports passifs et posture web`,
    executiveSummary: summary,
    findings: findingsInput,
    strideMatrix: [
      {
        category: 'I',
        targetAsset: `Surface cartographiée (${canonicalTarget})`,
        threat: 'Découverte de sous-domaines oubliés, bannières techniques ou services internes exposés.',
        likelihood: totalServicesCount > 0 ? 'moyenne' : 'faible',
        mitigation: 'Maintenir un inventaire CMDB à jour, désactiver les services orphelins et masquer les bannières.',
      },
      {
        category: 'E',
        targetAsset: 'Services d’administration & bases de données',
        threat: 'Accès non autorisé ou mouvement latéral via un port sensible (SSH, RDP, SMB, Docker, DB).',
        likelihood: findingsInput.some((f) => f.title.includes('Port')) ? 'élevée' : 'faible',
        mitigation: 'Segmenter les flux réseau (VLAN/VPN/pare-feu), imposer MFA et moindre privilège.',
      },
    ],
    authorizedScanPlan: [
      {
        phase: 'Revue d’inventaire & validation du périmètre',
        objective: 'Confirmer chaque actif, sous-domaine et service recensé auprès du propriétaire.',
        authorizedScopeRule: 'Strictement limité aux actifs détenus ou explicitement mandatés (Loi n° 2008-11).',
        safeguards: ['Aucune sonde active émise par Sora', 'Journalisation horodatée des changements'],
        expectedArtifacts: ['Inventaire CMDB validé', 'Liste des services à décommissionner'],
      },
      {
        phase: 'Remédiation & contre-audit défensif',
        objective: 'Fermer les expositions inutiles, appliquer les correctifs et vérifier la réduction du risque.',
        authorizedScopeRule: 'Validation prioritaire en environnement de préproduction ou fenêtre de maintenance.',
        safeguards: ['Sauvegarde préalable', 'Plan de retour arrière'],
        expectedArtifacts: ['Nouveau rapport de cartographie PDF / Word / PPT'],
      },
    ],
  });

  const cartography: AssetCartographyResult = {
    id: `map-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    mode,
    target: canonicalTarget,
    title: `Cartographie d’actifs — ${canonicalTarget}`,
    summary,
    legalBasis,
    nodes,
    edges,
    subdomains: Array.from(subdomains),
    resolvedIps: Array.from(resolvedIps),
    servicesCount: totalServicesCount,
    cves: Array.from(cveSet),
    sourcesUsed: Array.from(sourcesUsed),
    createdAt: Date.now(),
    auditReport: report,
  };

  let share: SharedResource | undefined;
  if (input.generateFiles !== false) {
    try {
      const slides = buildSlidesFromCartography(cartography, report);
      const created = await createPresentationShare({
        title: `Cartographie Securite - ${canonicalTarget}`,
        subtitle: `${mode === 'offline_private_import' ? 'Import hors-ligne privé' : 'Cartographie passive publique'} · Risque ${report.overallRiskLevel.toUpperCase()}`,
        slides,
        customSlug: `carto-${canonicalTarget.replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 28)}`,
      });
      share = created.resource;
      cartography.exportShare = share;
      report.exportShare = share;
    } catch {
      // Non-blocking export failure
    }
  }

  const finding: OsintFinding = {
    id: `carto-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    target: canonicalTarget,
    kind: 'audit',
    summary: `${cartography.title} — ${nodes.length} entités, ${edges.length} relations`,
    details: {
      Mode:
        mode === 'offline_private_import'
          ? 'Import hors-ligne (privé)'
          : 'Passif public',
      Noeuds: String(nodes.length),
      Relations: String(edges.length),
      Sous_domaines: String(subdomains.size),
      IPs: Array.from(resolvedIps).slice(0, 6).join(', ') || 'Aucune',
      Services: String(totalServicesCount),
      Sources: Array.from(sourcesUsed).join(' · '),
    },
    timestamp: Date.now(),
  };

  return { cartography, report, finding, share };
}
