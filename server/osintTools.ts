import dns from 'node:dns/promises';
import net from 'node:net';
import type { OsintFinding } from '../src/types/sora.ts';

const FQDN_REGEX =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

const BLOCKED_SUFFIXES = ['.local', '.internal', '.localhost', '.arpa', '.lan', '.home'];

function extractMappedIpv4(ipv6: string): string | null {
  const zoneIdx = ipv6.indexOf('%');
  const clean = (zoneIdx >= 0 ? ipv6.slice(0, zoneIdx) : ipv6).toLowerCase();
  const dottedMatch = clean.match(/^(?:::ffff:|(?:0+:){5}ffff:)(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (dottedMatch && net.isIPv4(dottedMatch[1])) {
    return dottedMatch[1];
  }
  const hexMatch = clean.match(/^(?:::ffff:|(?:0+:){5}ffff:)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hexMatch) {
    const hi = parseInt(hexMatch[1], 16);
    const lo = parseInt(hexMatch[2], 16);
    return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
  }
  return null;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
      return true;
    }
    const [a, b, c] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const mappedV4 = extractMappedIpv4(ip);
    if (mappedV4) {
      return isPrivateOrReservedIp(mappedV4);
    }
    const zoneIdx = ip.indexOf('%');
    const norm = (zoneIdx >= 0 ? ip.slice(0, zoneIdx) : ip).toLowerCase();
    if (
      norm === '::1' ||
      norm === '::' ||
      /^(?:0+:){7}0*[01]$/.test(norm) ||
      /^fe[89ab][0-9a-f]:/.test(norm) ||
      norm.startsWith('fec0:') ||
      norm.startsWith('fc') ||
      norm.startsWith('fd') ||
      norm.startsWith('ff') ||
      norm.startsWith('100::') ||
      norm.startsWith('2001:db8:') ||
      norm.startsWith('64:ff9b::') ||
      norm.startsWith('2002:')
    ) {
      return true;
    }
    return false;
  }
  return true;
}

export function normalizeAndValidateDomain(rawInput: string): string {
  let cleaned = rawInput.trim().toLowerCase();
  if (cleaned.startsWith('http://') || cleaned.startsWith('https://')) {
    try {
      const parsed = new URL(cleaned);
      cleaned = parsed.hostname.toLowerCase();
    } catch {
      throw new Error('Nom de domaine invalide.');
    }
  }
  cleaned = cleaned.replace(/\.$/, '');

  if (!cleaned || cleaned.length > 253 || net.isIP(cleaned) !== 0) {
    throw new Error('Seuls les noms de domaine publics valides sont acceptés.');
  }
  if (!FQDN_REGEX.test(cleaned)) {
    throw new Error('Format de nom de domaine invalide.');
  }
  if (BLOCKED_SUFFIXES.some((s) => cleaned.endsWith(s) || cleaned === s.slice(1))) {
    throw new Error('Les domaines locaux ou internes ne sont pas autorisés.');
  }
  return cleaned;
}

export async function assertPublicDnsResolution(domain: string): Promise<{
  ipv4: string[];
  ipv6: string[];
}> {
  const ipv4 = await dns.resolve4(domain).catch(() => [] as string[]);
  const ipv6 = await dns.resolve6(domain).catch(() => [] as string[]);

  const allIps = [...ipv4, ...ipv6];
  for (const ip of allIps) {
    if (isPrivateOrReservedIp(ip)) {
      throw new Error('Résolution IP privée ou réservée bloquée par mesure de sécurité.');
    }
  }
  return { ipv4, ipv6 };
}

export async function checkDomainSecurity(rawDomain: string): Promise<{
  finding: OsintFinding;
  rawResult: Record<string, unknown>;
}> {
  const domain = normalizeAndValidateDomain(rawDomain);
  const { ipv4, ipv6 } = await assertPublicDnsResolution(domain);

  const [mxRecords, txtRecords, dmarcRecords, nsRecords] = await Promise.all([
    dns.resolveMx(domain).catch(() => []),
    dns.resolveTxt(domain).catch(() => [] as string[][]),
    dns.resolveTxt(`_dmarc.${domain}`).catch(() => [] as string[][]),
    dns.resolveNs(domain).catch(() => [] as string[]),
  ]);

  const flatTxt = txtRecords.map((chunks) => chunks.join(''));
  const spfRecord = flatTxt.find((t) => t.toLowerCase().startsWith('v=spf1')) ?? null;

  const flatDmarc = dmarcRecords.map((chunks) => chunks.join(''));
  const dmarcRecord = flatDmarc.find((t) => t.toLowerCase().startsWith('v=dmarc1')) ?? null;

  let httpsStatus = 'Non testé';
  let hstsPresent = false;
  let cspPresent = false;

  if (ipv4.length > 0 || ipv6.length > 0) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(`https://${domain}`, {
        method: 'HEAD',
        redirect: 'manual',
        signal: controller.signal,
      });
      clearTimeout(timeout);
      httpsStatus = `HTTP ${res.status}`;
      hstsPresent = res.headers.has('strict-transport-security');
      cspPresent = res.headers.has('content-security-policy');
    } catch {
      httpsStatus = 'Inaccessible en HTTPS ou délai dépassé';
    }
  }

  const mxFormatted = mxRecords
    .sort((a, b) => a.priority - b.priority)
    .map((m) => `${m.exchange} (priorité ${m.priority})`);

  const finding: OsintFinding = {
    id: `osint-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    target: domain,
    kind: 'domain',
    summary: `Analyse DNS et posture sécurité pour ${domain}`,
    details: {
      IPv4: ipv4.length > 0 ? ipv4 : ['Aucun enregistrement A'],
      IPv6: ipv6.length > 0 ? ipv6 : ['Aucun enregistrement AAAA'],
      Serveurs_MX: mxFormatted.length > 0 ? mxFormatted : ['Aucun MX'],
      SPF: spfRecord ?? 'Absent',
      DMARC: dmarcRecord ?? 'Absent',
      Serveurs_NS: nsRecords.length > 0 ? nsRecords : ['Non résolu'],
      HTTPS: httpsStatus,
      HSTS: hstsPresent,
      CSP: cspPresent,
    },
    timestamp: Date.now(),
  };

  return {
    finding,
    rawResult: {
      domain,
      ipv4,
      ipv6,
      mx: mxFormatted,
      spf: spfRecord,
      dmarc: dmarcRecord,
      nameservers: nsRecords,
      httpsStatus,
      hstsPresent,
      cspPresent,
    },
  };
}

export async function lookupRdap(rawDomain: string): Promise<{
  finding: OsintFinding;
  rawResult: Record<string, unknown>;
}> {
  const domain = normalizeAndValidateDomain(rawDomain);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
      headers: { Accept: 'application/rdap+json, application/json' },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      return {
        finding: {
          id: `osint-${Date.now()}`,
          target: domain,
          kind: 'rdap',
          summary: `Information RDAP indisponible pour ${domain} (statut ${res.status})`,
          details: { statut_http: String(res.status) },
          timestamp: Date.now(),
        },
        rawResult: { domain, error: `RDAP HTTP ${res.status}` },
      };
    }

    const data = (await res.json()) as {
      ldhName?: string;
      status?: string[];
      events?: Array<{ eventAction?: string; eventDate?: string }>;
      nameservers?: Array<{ ldhName?: string }>;
      entities?: Array<{
        roles?: string[];
        vcardArray?: [string, Array<[string, Record<string, unknown>, string, string]>];
      }>;
    };

    const registrarEntity = data.entities?.find((e) =>
      e.roles?.includes('registrar')
    );
    const registrarFn = registrarEntity?.vcardArray?.[1]?.find(
      (entry) => entry[0] === 'fn'
    )?.[3];

    const regDate = data.events?.find((e) => e.eventAction === 'registration')?.eventDate ?? 'Inconnue';
    const expDate = data.events?.find((e) => e.eventAction === 'expiration')?.eventDate ?? 'Inconnue';
    const statuses = data.status ?? [];
    const ns = (data.nameservers ?? [])
      .map((n) => n.ldhName)
      .filter((v): v is string => Boolean(v));

    const finding: OsintFinding = {
      id: `osint-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      target: domain,
      kind: 'rdap',
      summary: `Fiche d'enregistrement RDAP publique pour ${domain}`,
      details: {
        Registrar: registrarFn ?? 'Non communiqué',
        Creation: regDate,
        Expiration: expDate,
        Statuts: statuses.length > 0 ? statuses : ['Non précisé'],
        Serveurs_NS: ns.length > 0 ? ns : ['Non précisé'],
      },
      timestamp: Date.now(),
      sources: [{ title: `RDAP — ${domain}`, uri: `https://rdap.org/domain/${domain}` }],
    };

    return {
      finding,
      rawResult: {
        domain,
        registrar: registrarFn ?? null,
        registrationDate: regDate,
        expirationDate: expDate,
        statuses,
        nameservers: ns,
      },
    };
  } catch (err) {
    clearTimeout(timeout);
    const msg = err instanceof Error ? err.message : 'Erreur réseau RDAP';
    return {
      finding: {
        id: `osint-${Date.now()}`,
        target: domain,
        kind: 'rdap',
        summary: `Échec de la requête RDAP pour ${domain}`,
        details: { erreur: msg },
        timestamp: Date.now(),
      },
      rawResult: { domain, error: msg },
    };
  }
}

export async function inspectEmailDomainContext(
  email: string,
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
          "L'utilisateur n'a pas encore confirmé qu'il s'agit de son adresse ou qu'il est autorisé. Demande-lui poliment confirmation avant toute analyse.",
      },
    };
  }

  const trimmed = email.trim().toLowerCase();
  const atIndex = trimmed.lastIndexOf('@');
  if (atIndex <= 0 || atIndex === trimmed.length - 1 || trimmed.includes(' ')) {
    return {
      rawResult: { status: 'invalid_email', error: 'Adresse e-mail invalide.' },
    };
  }

  const domain = trimmed.slice(atIndex + 1);
  try {
    const domainCheck = await checkDomainSecurity(domain);
    const finding: OsintFinding = {
      ...domainCheck.finding,
      target: trimmed,
      kind: 'email',
      summary: `Vérification autorisée du domaine messagerie (${domain}) et contexte de sécurité`,
      details: {
        ...domainCheck.finding.details,
        Autorisation: 'Confirmée par l’utilisateur',
        Domaine_messagerie: domain,
      },
    };
    return {
      finding,
      rawResult: {
        status: 'domain_inspected',
        emailDomain: domain,
        domainSecurity: domainCheck.rawResult,
        note:
          'La vérification technique du domaine (MX/SPF/DMARC) est effectuée. Pour une recherche complète dans les bases historiques de fuites (comme Have I Been Pwned), résume aussi les incidents publics connus du domaine si pertinents et recommande la vérification directe sur haveibeenpwned.com ainsi que l’activation du 2FA.',
      },
    };
  } catch (err) {
    return {
      rawResult: {
        status: 'error',
        error: err instanceof Error ? err.message : 'Erreur lors de la vérification du domaine.',
      },
    };
  }
}
