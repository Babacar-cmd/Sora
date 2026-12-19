import crypto from 'node:crypto';
import {
  getCountryCallingCode,
  isSupportedCountry,
  parsePhoneNumberFromString,
  type CountryCode,
  type NumberType,
} from 'libphonenumber-js/max';
import type {
  OsintFinding,
  PhoneActivityReport,
  PhoneBackupSessionInfo,
  PhoneCallEntry,
  PhoneContactActivitySummary,
  PhoneNumberAnalysisResult,
  PhonePublicMention,
  PhoneSmsEntry,
} from '../src/types/sora.ts';
import { fetchBingNewsRss } from './liveWebFallback.ts';

const PHONE_SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_PHONE_SESSIONS = 150;
const MAX_PARSED_SMS = 2000;
const MAX_PARSED_CALLS = 2000;

export interface PhoneSessionRecord {
  sessionId: string;
  sourceKind: 'backup_file' | 'twilio_voip';
  label: string;
  phoneNumber?: string;
  sms: PhoneSmsEntry[];
  calls: PhoneCallEntry[];
  connectedAt: number;
  lastUsedAt: number;
  expiresAt: number;
}

const globalPhoneStore = globalThis as typeof globalThis & {
  __soraPhoneSessions?: Map<string, PhoneSessionRecord>;
};

const phoneSessions = (globalPhoneStore.__soraPhoneSessions ??= new Map());

export class PhoneAuthError extends Error {
  reason: 'no_authorized_log_source' | 'invalid_credentials' | 'session_expired';
  status: number;
  phoneNumber?: string;

  constructor(
    reason: 'no_authorized_log_source' | 'invalid_credentials' | 'session_expired',
    message: string,
    status = 401,
    phoneNumber?: string
  ) {
    super(message);
    this.reason = reason;
    this.status = status;
    this.phoneNumber = phoneNumber;
  }
}

function cleanupExpiredPhoneSessions(): void {
  const now = Date.now();
  for (const [sid, rec] of phoneSessions.entries()) {
    if (rec.expiresAt <= now) phoneSessions.delete(sid);
  }
}

function enforcePhoneSessionCap(): void {
  if (phoneSessions.size < MAX_PHONE_SESSIONS) return;
  const oldest = Array.from(phoneSessions.values()).sort(
    (a, b) => a.lastUsedAt - b.lastUsedAt
  );
  while (phoneSessions.size >= MAX_PHONE_SESSIONS && oldest.length > 0) {
    const victim = oldest.shift();
    if (victim) phoneSessions.delete(victim.sessionId);
  }
}

const NUMBER_TYPE_LABELS: Record<string, string> = {
  MOBILE: 'Mobile',
  FIXED_LINE: 'Ligne fixe',
  FIXED_LINE_OR_MOBILE: 'Fixe ou mobile',
  VOIP: 'VoIP / Ligne Internet',
  TOLL_FREE: 'Numéro vert / Gratuit',
  PREMIUM_RATE: 'Numéro surtaxé',
  SHARED_COST: 'Coût partagé',
  PERSONAL_NUMBER: 'Numéro personnel',
  PAGER: 'Messagerie / Pager',
  UAN: 'Numéro universel d’entreprise',
  VOICEMAIL: 'Messagerie vocale',
};

const PRIMARY_TIMEZONE_BY_COUNTRY: Record<string, string> = {
  SN: 'Africa/Dakar (UTC+0)',
  FR: 'Europe/Paris (UTC+1/+2)',
  US: 'America/New_York à Pacific (UTC-5 à -8)',
  CA: 'America/Toronto à Pacific (UTC-3:30 à -8)',
  GB: 'Europe/London (UTC+0/+1)',
  DE: 'Europe/Berlin (UTC+1/+2)',
  ES: 'Europe/Madrid (UTC+1/+2)',
  IT: 'Europe/Rome (UTC+1/+2)',
  BE: 'Europe/Brussels (UTC+1/+2)',
  CH: 'Europe/Zurich (UTC+1/+2)',
  MA: 'Africa/Casablanca (UTC+1)',
  DZ: 'Africa/Algiers (UTC+1)',
  TN: 'Africa/Tunis (UTC+1)',
  CI: 'Africa/Abidjan (UTC+0)',
  ML: 'Africa/Bamako (UTC+0)',
  GN: 'Africa/Conakry (UTC+0)',
  GM: 'Africa/Banjul (UTC+0)',
  MR: 'Africa/Nouakchott (UTC+0)',
  BF: 'Africa/Ouagadougou (UTC+0)',
  TG: 'Africa/Lome (UTC+0)',
  BJ: 'Africa/Porto-Novo (UTC+1)',
  NE: 'Africa/Niamey (UTC+1)',
  CM: 'Africa/Douala (UTC+1)',
  GA: 'Africa/Libreville (UTC+1)',
  CG: 'Africa/Brazzaville (UTC+1)',
  CD: 'Africa/Kinshasa / Lubumbashi (UTC+1/+2)',
  NG: 'Africa/Lagos (UTC+1)',
  GH: 'Africa/Accra (UTC+0)',
  KE: 'Africa/Nairobi (UTC+3)',
  ZA: 'Africa/Johannesburg (UTC+2)',
  EG: 'Africa/Cairo (UTC+2)',
  AE: 'Asia/Dubai (UTC+4)',
  SA: 'Asia/Riyadh (UTC+3)',
  TR: 'Europe/Istanbul (UTC+3)',
  BR: 'America/Sao_Paulo (UTC-3)',
  IN: 'Asia/Kolkata (UTC+5:30)',
  CN: 'Asia/Shanghai (UTC+8)',
  JP: 'Asia/Tokyo (UTC+9)',
  AU: 'Australia/Sydney (UTC+10/+11)',
};

const regionNamesFr = new Intl.DisplayNames(['fr'], { type: 'region' });

function formatCountryNameFr(country?: string): string | undefined {
  if (!country) return undefined;
  try {
    return regionNamesFr.of(country.toUpperCase()) || country;
  } catch {
    return country;
  }
}

function normalizePhoneInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // Normalize international dialing prefix `00` into `+`
  const noSeparators = trimmed.replace(/[\s().-]+/g, '');
  if (noSeparators.startsWith('00') && noSeparators.length > 4) {
    return `+${noSeparators.slice(2)}`;
  }
  return trimmed;
}

export function normalizeDigitsForMatch(raw: string): string {
  return raw.replace(/\D+/g, '');
}

function numbersMatchLoose(a: string, b: string): boolean {
  const da = normalizeDigitsForMatch(a);
  const db = normalizeDigitsForMatch(b);
  if (!da || !db) return false;
  if (da === db) return true;
  if (da.length >= 7 && db.length >= 7) {
    return da.slice(-8) === db.slice(-8);
  }
  return false;
}

export async function inspectInternationalPhoneNumber(
  rawNumber: string,
  defaultCountry?: string
): Promise<{
  analysis: PhoneNumberAnalysisResult;
  finding: OsintFinding;
}> {
  const cleaned = normalizePhoneInput(rawNumber);
  if (!cleaned) {
    throw new Error('Veuillez saisir un numéro de téléphone avec son indicatif international (ex. +221..., +33..., +1...).');
  }

  const parsedDefault =
    defaultCountry && isSupportedCountry(defaultCountry.toUpperCase() as CountryCode)
      ? (defaultCountry.toUpperCase() as CountryCode)
      : undefined;

  let phone = parsePhoneNumberFromString(cleaned, parsedDefault);
  if (!phone && !cleaned.startsWith('+')) {
    const digitsOnly = cleaned.replace(/\D+/g, '');
    if (digitsOnly.length >= 7) {
      phone = parsePhoneNumberFromString(`+${digitsOnly}`);
    }
  }

  if (!phone) {
    throw new Error(
      'Numéro non reconnu. Précisez l’indicatif pays complet (ex. +221 77 000 00 00, +33 6 00 00 00 00, +1 415 555 0100).'
    );
  }

  const countryCode = phone.country;
  const countryName = formatCountryNameFr(countryCode);
  const callingCode = `+${phone.countryCallingCode || (countryCode ? getCountryCallingCode(countryCode) : '')}`;
  const rawType: NumberType | undefined = phone.getType();
  const numberType =
    (rawType && NUMBER_TYPE_LABELS[rawType]) || 'Type non précisé (standard)';

  const timezoneHint =
    (countryCode && PRIMARY_TIMEZONE_BY_COUNTRY[countryCode]) ||
    (countryName ? `Fuseau horaire principal : ${countryName}` : 'Selon indicatif international');

  const e164 = phone.number;
  const internationalFormat = phone.formatInternational();
  const nationalFormat = phone.formatNational();
  const rfc3966Uri = phone.getURI();
  const isValid = phone.isValid();
  const isPossible = phone.isPossible();

  // Safe public web mention lookup for business/official numbers
  const publicMentions: PhonePublicMention[] = [];
  if (isValid || isPossible) {
    const queryVariants = `"${internationalFormat}" OR "${e164}"`;
    const webRes = await fetchBingNewsRss(queryVariants, 4).catch(() => ({
      articles: [],
      summary: '',
      sources: [],
    }));
    for (const art of webRes.articles) {
      publicMentions.push({
        title: art.title,
        url: art.url,
        source: art.source,
        publishedAt: art.publishedAt,
        snippet: art.description ? art.description.slice(0, 180) : undefined,
      });
    }
  }

  const analysis: PhoneNumberAnalysisResult = {
    rawInput: rawNumber.trim(),
    e164,
    internationalFormat,
    nationalFormat,
    rfc3966Uri,
    countryCode,
    countryName,
    callingCode,
    numberType,
    isValid,
    isPossible,
    timezoneHint,
    publicMentions,
    generatedAt: Date.now(),
    note:
      'Analyse technique internationale (E.164) et mentions publiques web. Les SMS privés, appels manqués ou appels récents ne sont jamais accessibles à distance sans sauvegarde personnelle importée ou accès API VoIP à votre propre ligne.',
  };

  const finding: OsintFinding = {
    id: `osint-phone-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    target: internationalFormat,
    kind: 'phone',
    summary: `Analyse internationale du numéro ${internationalFormat}${countryName ? ` (${countryName})` : ''}`,
    details: {
      Format_E164: e164,
      Indicatif: callingCode,
      Pays_ou_zone: countryName ? `${countryName} (${countryCode})` : 'Indicatif international / multi-zones',
      Type_de_ligne: numberType,
      Valide_selon_plan_ITU: isValid,
      Format_national: nationalFormat,
      Fuseau_indicatif: timezoneHint,
      Mentions_publiques:
        publicMentions.length > 0
          ? publicMentions.map((m) => `${m.title} (${m.source})`)
          : ['Aucune mention publique indexée'],
    },
    timestamp: Date.now(),
    sources: publicMentions.map((m) => ({
      title: `${m.title} (${m.source})`,
      uri: m.url,
    })),
  };

  return { analysis, finding };
}

function unescapeXmlAttr(val: string): string {
  return val
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const n = Number.parseInt(hex, 16);
      return Number.isFinite(n) ? String.fromCodePoint(n) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const n = Number.parseInt(dec, 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : '';
    })
    .replace(/&amp;/g, '&');
}

function parseXmlAttributes(attrText: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRe = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(attrText)) !== null) {
    const key = m[1].toLowerCase();
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    attrs[key] = unescapeXmlAttr(m[2] ?? m[3] ?? '');
  }
  return attrs;
}

function parseTimestampFlexible(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw < 1e12 ? raw * 1000 : raw;
  }
  if (typeof raw === 'string') {
    const clean = raw.trim();
    if (!clean) return Date.now();
    if (/^\d{10,13}$/.test(clean)) {
      const n = Number(clean);
      return clean.length === 10 ? n * 1000 : n;
    }
    const parsed = Date.parse(clean);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Date.now();
}

function mapSmsDirection(rawType: unknown): 'incoming' | 'outgoing' | 'unknown' {
  const s = String(rawType ?? '').trim().toLowerCase();
  if (s === '1' || s === 'inbox' || s === 'incoming' || s === 'inbound' || s === 'received' || s === 'reçu' || s === 'entrant') {
    return 'incoming';
  }
  if (s === '2' || s === 'sent' || s === 'outgoing' || s === 'outbound' || s === 'outbound-api' || s === 'envoyé' || s === 'sortant') {
    return 'outgoing';
  }
  return 'unknown';
}

function mapCallType(rawType: unknown, statusHint?: unknown): PhoneCallEntry['callType'] {
  const s = String(rawType ?? '').trim().toLowerCase();
  const st = String(statusHint ?? '').trim().toLowerCase();

  if (
    s === '3' ||
    s === 'missed' ||
    s === 'manqué' ||
    s === 'appel manqué' ||
    (s.includes('inbound') && (st === 'no-answer' || st === 'canceled')) ||
    st === 'no-answer'
  ) {
    return 'missed';
  }
  if (s === '5' || s === 'rejected' || s === 'declined' || s === '6' || s === 'blocked' || st === 'busy' || st === 'failed') {
    return 'rejected';
  }
  if (s === '4' || s === 'voicemail' || s === 'messagerie') {
    return 'voicemail';
  }
  if (s === '1' || s === 'incoming' || s === 'inbound' || s === 'entrant' || s === 'received') {
    return 'incoming';
  }
  if (s === '2' || s === 'outgoing' || s === 'outbound' || s.startsWith('outbound') || s === 'sortant' || s === 'dialed') {
    return 'outgoing';
  }
  return 'unknown';
}

function parseSmsBackupRestoreXml(text: string): {
  sms: PhoneSmsEntry[];
  calls: PhoneCallEntry[];
} {
  const sms: PhoneSmsEntry[] = [];
  const calls: PhoneCallEntry[] = [];

  // Parse <sms ... /> tags cleanly without any XML entity loader
  const smsTagRe = /<sms\b([^>]*?)\/?>/gi;
  let match: RegExpExecArray | null;
  while ((match = smsTagRe.exec(text)) !== null) {
    if (sms.length >= MAX_PARSED_SMS) break;
    const attrs = parseXmlAttributes(match[1]);
    const address = (attrs.address || '').trim();
    const body = (attrs.body || '').trim();
    if (!address && !body) continue;
    const timestamp = parseTimestampFlexible(attrs.date);
    sms.push({
      id: `sms-xml-${sms.length + 1}`,
      direction: mapSmsDirection(attrs.type),
      address: address || 'Inconnu',
      contactName: attrs.contact_name && attrs.contact_name !== '(Unknown)' ? attrs.contact_name : undefined,
      body: body.slice(0, 600),
      timestamp,
      dateIso: new Date(timestamp).toISOString(),
      read: attrs.read !== '0',
    });
  }

  // Parse <call ... /> tags cleanly
  const callTagRe = /<call\b([^>]*?)\/?>/gi;
  while ((match = callTagRe.exec(text)) !== null) {
    if (calls.length >= MAX_PARSED_CALLS) break;
    const attrs = parseXmlAttributes(match[1]);
    const number = (attrs.number || '').trim();
    if (!number) continue;
    const timestamp = parseTimestampFlexible(attrs.date);
    const duration = Math.max(0, Number.parseInt(attrs.duration || '0', 10) || 0);
    calls.push({
      id: `call-xml-${calls.length + 1}`,
      callType: mapCallType(attrs.type),
      number,
      contactName: attrs.contact_name && attrs.contact_name !== '(Unknown)' ? attrs.contact_name : undefined,
      durationSeconds: duration,
      timestamp,
      dateIso: new Date(timestamp).toISOString(),
    });
  }

  return { sms, calls };
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseCsvBackup(text: string): {
  sms: PhoneSmsEntry[];
  calls: PhoneCallEntry[];
} {
  const lines = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return { sms: [], calls: [] };

  const headerLine = lines[0];
  const delimiter =
    (headerLine.match(/;/g)?.length ?? 0) > (headerLine.match(/,/g)?.length ?? 0)
      ? ';'
      : ',';
  const headers = splitCsvLine(headerLine, delimiter).map((h) => h.toLowerCase());

  const findCol = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h.includes(c)));

  const numIdx = findCol(['number', 'numéro', 'numero', 'phone', 'téléphone', 'telephone', 'address', 'from', 'to', 'contact']);
  const nameIdx = findCol(['name', 'nom', 'contact']);
  const typeIdx = findCol(['type', 'direction', 'statut', 'status', 'kind', 'catégorie']);
  const dateIdx = findCol(['date', 'time', 'timestamp', 'horodatage']);
  const durIdx = findCol(['duration', 'durée', 'duree', 'seconds']);
  const bodyIdx = findCol(['body', 'message', 'sms', 'texte', 'text', 'contenu']);

  const sms: PhoneSmsEntry[] = [];
  const calls: PhoneCallEntry[] = [];

  for (let i = 1; i < lines.length && sms.length + calls.length < MAX_PARSED_SMS + MAX_PARSED_CALLS; i += 1) {
    const cols = splitCsvLine(lines[i], delimiter);
    const number = (numIdx >= 0 ? cols[numIdx] : cols[0]) || '';
    const body = bodyIdx >= 0 ? cols[bodyIdx] || '' : '';
    const rawType = typeIdx >= 0 ? cols[typeIdx] || '' : '';
    const rawDate = dateIdx >= 0 ? cols[dateIdx] || '' : '';
    const rawDur = durIdx >= 0 ? cols[durIdx] || '' : '';
    const contactName =
      nameIdx >= 0 && nameIdx !== numIdx && cols[nameIdx] ? cols[nameIdx] : undefined;

    if (!number && !body) continue;
    const timestamp = parseTimestampFlexible(rawDate);

    if (body) {
      sms.push({
        id: `sms-csv-${sms.length + 1}`,
        direction: mapSmsDirection(rawType),
        address: number || 'Inconnu',
        contactName,
        body: body.slice(0, 600),
        timestamp,
        dateIso: new Date(timestamp).toISOString(),
      });
    } else {
      const durationSeconds = Math.max(0, Number.parseInt(rawDur, 10) || 0);
      calls.push({
        id: `call-csv-${calls.length + 1}`,
        callType: mapCallType(rawType),
        number: number || 'Inconnu',
        contactName,
        durationSeconds,
        timestamp,
        dateIso: new Date(timestamp).toISOString(),
      });
    }
  }

  return { sms, calls };
}

function parseJsonBackup(text: string): {
  sms: PhoneSmsEntry[];
  calls: PhoneCallEntry[];
} {
  const parsed = JSON.parse(text) as unknown;
  const sms: PhoneSmsEntry[] = [];
  const calls: PhoneCallEntry[] = [];

  const ingestRow = (row: unknown, defaultKind?: 'sms' | 'call') => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return;
    const r = row as Record<string, unknown>;
    const number = String(
      r.number ?? r.address ?? r.phone ?? r.from ?? r.to ?? ''
    ).trim();
    const contactName =
      typeof (r.contactName ?? r.contact_name ?? r.name) === 'string'
        ? String(r.contactName ?? r.contact_name ?? r.name).trim()
        : undefined;
    const body = typeof (r.body ?? r.message ?? r.text) === 'string'
      ? String(r.body ?? r.message ?? r.text).trim()
      : '';
    const timestamp = parseTimestampFlexible(r.timestamp ?? r.date ?? r.created_at);

    if ((defaultKind === 'sms' || body) && sms.length < MAX_PARSED_SMS) {
      sms.push({
        id: `sms-json-${sms.length + 1}`,
        direction: mapSmsDirection(r.direction ?? r.type),
        address: number || 'Inconnu',
        contactName,
        body: body.slice(0, 600),
        timestamp,
        dateIso: new Date(timestamp).toISOString(),
        read: r.read !== false && r.read !== 0,
      });
    } else if (number && calls.length < MAX_PARSED_CALLS) {
      const durationSeconds = Math.max(
        0,
        Number(r.durationSeconds ?? r.duration ?? 0) || 0
      );
      calls.push({
        id: `call-json-${calls.length + 1}`,
        callType: mapCallType(r.callType ?? r.type ?? r.direction, r.status),
        number,
        contactName,
        durationSeconds,
        timestamp,
        dateIso: new Date(timestamp).toISOString(),
      });
    }
  };

  if (Array.isArray(parsed)) {
    for (const item of parsed) ingestRow(item);
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.sms)) for (const s of obj.sms) ingestRow(s, 'sms');
    if (Array.isArray(obj.messages)) for (const s of obj.messages) ingestRow(s, 'sms');
    if (Array.isArray(obj.calls)) for (const c of obj.calls) ingestRow(c, 'call');
  }

  return { sms, calls };
}

export function importPhoneBackupSession(options: {
  fileBuffer: Buffer;
  fileName: string;
  ownerPhoneNumber?: string;
}): PhoneBackupSessionInfo {
  cleanupExpiredPhoneSessions();
  enforcePhoneSessionCap();

  const lower = options.fileName.trim().toLowerCase();
  const text = options.fileBuffer.toString('utf8');
  if (!text.trim()) {
    throw new Error('Le fichier de sauvegarde importé est vide.');
  }

  let sms: PhoneSmsEntry[] = [];
  let calls: PhoneCallEntry[] = [];

  if (lower.endsWith('.xml')) {
    ({ sms, calls } = parseSmsBackupRestoreXml(text));
  } else if (lower.endsWith('.json')) {
    try {
      ({ sms, calls } = parseJsonBackup(text));
    } catch {
      throw new Error('Le fichier JSON fourni est invalide.');
    }
  } else if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
    ({ sms, calls } = parseCsvBackup(text));
  } else {
    throw new Error(
      'Format non pris en charge. Importez une sauvegarde .xml (SMS Backup & Restore), .csv, .json ou .txt.'
    );
  }

  if (sms.length === 0 && calls.length === 0) {
    throw new Error(
      'Aucun SMS ni appel valide n’a pu être extrait de cette sauvegarde.'
    );
  }

  sms.sort((a, b) => b.timestamp - a.timestamp);
  calls.sort((a, b) => b.timestamp - a.timestamp);

  const sessionId = `ph-${crypto.randomUUID()}`;
  const now = Date.now();
  const missedCallCount = calls.filter((c) => c.callType === 'missed').length;

  const rec: PhoneSessionRecord = {
    sessionId,
    sourceKind: 'backup_file',
    label: options.fileName.trim(),
    phoneNumber: options.ownerPhoneNumber?.trim() || undefined,
    sms,
    calls,
    connectedAt: now,
    lastUsedAt: now,
    expiresAt: now + PHONE_SESSION_TTL_MS,
  };
  phoneSessions.set(sessionId, rec);

  return {
    sessionId,
    sourceKind: 'backup_file',
    label: rec.label,
    phoneNumber: rec.phoneNumber,
    smsCount: sms.length,
    callCount: calls.length,
    missedCallCount,
    connectedAt: now,
  };
}

export async function connectTwilioVoipSession(options: {
  accountSid: string;
  authToken: string;
  phoneNumber?: string;
}): Promise<PhoneBackupSessionInfo> {
  cleanupExpiredPhoneSessions();
  enforcePhoneSessionCap();

  const sid = options.accountSid.trim();
  const token = options.authToken.trim();
  if (!/^AC[a-f0-9]{32}$/i.test(sid)) {
    throw new PhoneAuthError(
      'invalid_credentials',
      'Identifiant Twilio Account SID invalide (format attendu : AC suivi de 32 caractères hexadécimaux).',
      400
    );
  }
  if (!token || token.length < 16 || token.length > 256) {
    throw new PhoneAuthError(
      'invalid_credentials',
      'Jeton Auth Token Twilio invalide.',
      400
    );
  }

  let normalizedOwnedNumber: string | undefined;
  if (options.phoneNumber && options.phoneNumber.trim()) {
    const parsed = parsePhoneNumberFromString(normalizePhoneInput(options.phoneNumber));
    if (!parsed) {
      throw new PhoneAuthError(
        'invalid_credentials',
        'Numéro VoIP Twilio invalide. Utilisez le format international (ex. +14155550100).',
        400
      );
    }
    normalizedOwnedNumber = parsed.number;
  }

  const authHeader = `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`;
  const base = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}`;

  const [msgRes, callRes] = await Promise.all([
    fetch(`${base}/Messages.json?PageSize=100`, {
      headers: { Authorization: authHeader, Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    }),
    fetch(`${base}/Calls.json?PageSize=100`, {
      headers: { Authorization: authHeader, Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    }),
  ]);

  if (msgRes.status === 401 || msgRes.status === 403 || callRes.status === 401 || callRes.status === 403) {
    throw new PhoneAuthError(
      'invalid_credentials',
      'Twilio a refusé ces identifiants (Account SID ou Auth Token incorrect).',
      401
    );
  }
  if (!msgRes.ok && !callRes.ok) {
    throw new Error(`Impossible d’interroger votre compte Twilio (HTTP ${msgRes.status}).`);
  }

  const msgJson = msgRes.ok
    ? ((await msgRes.json()) as {
        messages?: Array<{
          sid?: string;
          from?: string;
          to?: string;
          body?: string;
          direction?: string;
          date_sent?: string;
          date_created?: string;
        }>;
      })
    : { messages: [] };

  const callJson = callRes.ok
    ? ((await callRes.json()) as {
        calls?: Array<{
          sid?: string;
          from?: string;
          to?: string;
          direction?: string;
          status?: string;
          duration?: string;
          start_time?: string;
          date_created?: string;
        }>;
      })
    : { calls: [] };

  const sms: PhoneSmsEntry[] = [];
  for (const m of msgJson.messages ?? []) {
    const from = (m.from || '').trim();
    const to = (m.to || '').trim();
    if (
      normalizedOwnedNumber &&
      !numbersMatchLoose(from, normalizedOwnedNumber) &&
      !numbersMatchLoose(to, normalizedOwnedNumber)
    ) {
      continue;
    }
    const dir = mapSmsDirection(m.direction);
    const counterpart = dir === 'outgoing' ? to || from : from || to;
    const ts = parseTimestampFlexible(m.date_sent || m.date_created);
    sms.push({
      id: m.sid || `tw-sms-${sms.length + 1}`,
      direction: dir,
      address: counterpart || 'Inconnu',
      body: (m.body || '').slice(0, 600),
      timestamp: ts,
      dateIso: new Date(ts).toISOString(),
    });
  }

  const calls: PhoneCallEntry[] = [];
  for (const c of callJson.calls ?? []) {
    const from = (c.from || '').trim();
    const to = (c.to || '').trim();
    if (
      normalizedOwnedNumber &&
      !numbersMatchLoose(from, normalizedOwnedNumber) &&
      !numbersMatchLoose(to, normalizedOwnedNumber)
    ) {
      continue;
    }
    const callType = mapCallType(c.direction, c.status);
    const counterpart = callType === 'outgoing' ? to || from : from || to;
    const ts = parseTimestampFlexible(c.start_time || c.date_created);
    calls.push({
      id: c.sid || `tw-call-${calls.length + 1}`,
      callType,
      number: counterpart || 'Inconnu',
      durationSeconds: Math.max(0, Number.parseInt(c.duration || '0', 10) || 0),
      timestamp: ts,
      dateIso: new Date(ts).toISOString(),
    });
  }

  sms.sort((a, b) => b.timestamp - a.timestamp);
  calls.sort((a, b) => b.timestamp - a.timestamp);

  const sessionId = `ph-${crypto.randomUUID()}`;
  const now = Date.now();
  const missedCallCount = calls.filter((c) => c.callType === 'missed').length;
  const label = normalizedOwnedNumber
    ? `Twilio VoIP · ${normalizedOwnedNumber}`
    : `Twilio VoIP (${sid.slice(0, 8)}…)`;

  const rec: PhoneSessionRecord = {
    sessionId,
    sourceKind: 'twilio_voip',
    label,
    phoneNumber: normalizedOwnedNumber,
    sms,
    calls,
    connectedAt: now,
    lastUsedAt: now,
    expiresAt: now + PHONE_SESSION_TTL_MS,
  };
  phoneSessions.set(sessionId, rec);

  return {
    sessionId,
    sourceKind: 'twilio_voip',
    label,
    phoneNumber: normalizedOwnedNumber,
    smsCount: sms.length,
    callCount: calls.length,
    missedCallCount,
    connectedAt: now,
  };
}

export function deletePhoneSession(sessionId: string): void {
  phoneSessions.delete(sessionId);
}

export function parsePhoneSessionsHeader(rawHeader: unknown): string[] {
  if (typeof rawHeader !== 'string' || !rawHeader.trim()) return [];
  try {
    const parsed = JSON.parse(rawHeader) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, 20);
  } catch {
    return [];
  }
}

export function queryPhoneActivitySession(
  sessionIds: string[],
  options: {
    sessionId?: string;
    filterNumber?: string;
    category?: 'all' | 'missed' | 'calls' | 'sms';
    limit?: number;
    explicitConfirmed: boolean;
  }
): PhoneActivityReport {
  if (!options.explicitConfirmed) {
    throw new PhoneAuthError(
      'no_authorized_log_source',
      'Confirmation explicite requise pour consulter vos SMS ou journaux d’appels importés.',
      400,
      options.filterNumber
    );
  }

  cleanupExpiredPhoneSessions();

  const candidateIds = options.sessionId
    ? [options.sessionId]
    : sessionIds;
  const activeRecords = candidateIds
    .map((id) => phoneSessions.get(id))
    .filter((rec): rec is PhoneSessionRecord => Boolean(rec));

  if (activeRecords.length === 0) {
    throw new PhoneAuthError(
      'no_authorized_log_source',
      'Aucune sauvegarde personnelle (.xml/.csv/.json) ni ligne VoIP Twilio autorisée n’est actuellement chargée pour lire des SMS ou journaux d’appels.',
      401,
      options.filterNumber
    );
  }

  // Pick the most recent matching record
  const rec = activeRecords.sort((a, b) => b.lastUsedAt - a.lastUsedAt)[0];
  rec.lastUsedAt = Date.now();
  rec.expiresAt = rec.lastUsedAt + PHONE_SESSION_TTL_MS;

  const filterRaw = options.filterNumber?.trim();
  const limit = Math.max(10, Math.min(options.limit ?? 80, 250));

  const smsFiltered = filterRaw
    ? rec.sms.filter(
        (m) =>
          numbersMatchLoose(m.address, filterRaw) ||
          (m.contactName && m.contactName.toLowerCase().includes(filterRaw.toLowerCase())) ||
          m.body.toLowerCase().includes(filterRaw.toLowerCase())
      )
    : rec.sms;

  const callsFiltered = filterRaw
    ? rec.calls.filter(
        (c) =>
          numbersMatchLoose(c.number, filterRaw) ||
          (c.contactName && c.contactName.toLowerCase().includes(filterRaw.toLowerCase()))
      )
    : rec.calls;

  const missedCallsCount = callsFiltered.filter((c) => c.callType === 'missed').length;
  const incomingCallsCount = callsFiltered.filter((c) => c.callType === 'incoming').length;
  const outgoingCallsCount = callsFiltered.filter((c) => c.callType === 'outgoing').length;
  const rejectedOrVoicemailCount = callsFiltered.filter(
    (c) => c.callType === 'rejected' || c.callType === 'voicemail'
  ).length;

  const contactsMap = new Map<string, PhoneContactActivitySummary>();
  const bumpContact = (
    num: string,
    contactName: string | undefined,
    ts: number,
    kind: 'sms' | 'call',
    missed: boolean
  ) => {
    const key = normalizeDigitsForMatch(num).slice(-9) || num.toLowerCase();
    const existing = contactsMap.get(key) ?? {
      number: num,
      contactName,
      smsCount: 0,
      callCount: 0,
      missedCount: 0,
      lastActivityAt: 0,
    };
    if (!existing.contactName && contactName) existing.contactName = contactName;
    if (kind === 'sms') existing.smsCount += 1;
    if (kind === 'call') existing.callCount += 1;
    if (missed) existing.missedCount += 1;
    if (ts > existing.lastActivityAt) existing.lastActivityAt = ts;
    contactsMap.set(key, existing);
  };

  for (const m of smsFiltered) bumpContact(m.address, m.contactName, m.timestamp, 'sms', false);
  for (const c of callsFiltered)
    bumpContact(c.number, c.contactName, c.timestamp, 'call', c.callType === 'missed');

  const topContacts = Array.from(contactsMap.values())
    .sort((a, b) => b.lastActivityAt - a.lastActivityAt)
    .slice(0, 15);

  const category = options.category ?? 'all';
  const recentSms = category === 'calls' || category === 'missed' ? [] : smsFiltered.slice(0, limit);
  const recentCalls =
    category === 'sms'
      ? []
      : category === 'missed'
      ? callsFiltered.filter((c) => c.callType === 'missed').slice(0, limit)
      : callsFiltered.slice(0, limit);

  return {
    sessionId: rec.sessionId,
    sourceKind: rec.sourceKind,
    sourceLabel: rec.label,
    targetFilter: filterRaw || undefined,
    totalSmsCount: smsFiltered.length,
    totalCallCount: callsFiltered.length,
    missedCallsCount,
    incomingCallsCount,
    outgoingCallsCount,
    rejectedOrVoicemailCount,
    topContacts,
    recentSms,
    recentCalls,
    generatedAt: Date.now(),
  };
}
