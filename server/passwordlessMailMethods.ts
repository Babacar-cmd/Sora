import crypto from 'node:crypto';
import JSZip from 'jszip';
import { simpleParser } from 'mailparser';
import type {
  EmailPublicFootprintResult,
  EmailPublicFootprintSignal,
  ExternalMailSessionInfo,
  GmailInboxInventoryResult,
  GmailInboxMessageSummary,
  GmailPlatformEntry,
  GmailPlatformInventoryResult,
} from '../src/types/sora.ts';
import {
  classifyPlatformSignal,
  cleanServiceDisplayName,
  extractRootDomain,
  GmailAuthError,
  normalizeEmailForCompare,
  parseFromHeader,
  stripHtmlTagsSafely,
} from './gmailInventory.ts';
import {
  detectEmailProviderInfo,
  extractValidEmail,
  validateImapHostPublic,
} from './externalEmailInventory.ts';

const ARCHIVE_SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_ARCHIVE_SESSIONS = 150;
const MAX_ARCHIVE_MESSAGES = 400;
const MAX_ZIP_ENTRIES = 1500;
const MAX_ZIP_DECOMPRESSED_BYTES = 45 * 1024 * 1024;
const JMAP_SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_JMAP_SESSIONS = 500;

interface ParsedArchiveMessage {
  id: string;
  fromName: string;
  fromEmail: string;
  fromDomain: string;
  subject: string;
  hasUnsubscribe: boolean;
  dateStr: string;
  timestamp: number;
  unread: boolean;
  snippet: string;
  bodyPreview?: string;
  hasAttachments: boolean;
  attachmentCount: number;
  isInboxLike: boolean;
}

export interface ArchiveMailSessionRecord {
  sessionId: string;
  email: string;
  normalizedEmail: string;
  fileName: string;
  providerLabel: string;
  messages: ParsedArchiveMessage[];
  connectedAt: number;
  lastUsedAt: number;
  expiresAt: number;
}

export interface JmapMailSessionRecord {
  sessionId: string;
  email: string;
  normalizedEmail: string;
  providerLabel: string;
  apiUrl: string;
  accountId: string;
  token: string;
  connectedAt: number;
  lastUsedAt: number;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __soraArchiveMailSessions?: Map<string, ArchiveMailSessionRecord>;
  __soraJmapMailSessions?: Map<string, JmapMailSessionRecord>;
};

const archiveMailSessions = (globalStore.__soraArchiveMailSessions ??=
  new Map());
const jmapMailSessions = (globalStore.__soraJmapMailSessions ??= new Map());

function cleanupExpiredArchiveSessions(): void {
  const now = Date.now();
  for (const [sid, rec] of archiveMailSessions.entries()) {
    if (rec.expiresAt <= now) archiveMailSessions.delete(sid);
  }
}

function cleanupExpiredJmapSessions(): void {
  const now = Date.now();
  for (const [sid, rec] of jmapMailSessions.entries()) {
    if (rec.expiresAt <= now) jmapMailSessions.delete(sid);
  }
}

export function splitMboxMessages(mboxText: string): Buffer[] {
  const normalized = mboxText.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const chunks: Buffer[] = [];
  let current: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    // Standard mbox "From " separator line
    if (/^From \S+/.test(line) && (i === 0 || lines[i - 1] === '' || current.length > 0)) {
      if (current.length > 0) {
        const joined = current.join('\n').trim();
        if (joined) chunks.push(Buffer.from(joined, 'utf8'));
        if (chunks.length >= MAX_ARCHIVE_MESSAGES) break;
      }
      current = [];
      continue;
    }
    current.push(line.startsWith('>From ') ? line.slice(1) : line);
  }

  if (current.length > 0 && chunks.length < MAX_ARCHIVE_MESSAGES) {
    const joined = current.join('\n').trim();
    if (joined) chunks.push(Buffer.from(joined, 'utf8'));
  }

  return chunks;
}

async function parseSingleEmailBuffer(
  rawBuf: Buffer,
  idx: number,
  sourceHint?: string
): Promise<{
  parsed: ParsedArchiveMessage;
  recipientCandidates: string[];
} | null> {
  const mail = await simpleParser(rawBuf).catch(() => null);
  if (!mail) return null;

  const rawFrom = mail.from?.text || '';
  const parsedFrom = parseFromHeader(rawFrom);
  const subject = (mail.subject || '').trim() || '(Sans objet)';
  const ts =
    mail.date instanceof Date && Number.isFinite(mail.date.getTime())
      ? mail.date.getTime()
      : Date.now();
  const dateStr =
    mail.date instanceof Date && Number.isFinite(mail.date.getTime())
      ? mail.date.toUTCString()
      : '';
  const hasUnsubscribe = Boolean(mail.headers.get('list-unsubscribe'));

  const plainText = (mail.text || '').trim();
  const htmlAsText =
    typeof mail.html === 'string' ? stripHtmlTagsSafely(mail.html) : '';
  const cleanBody = (plainText || htmlAsText)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 420);

  const attachmentCount = Array.isArray(mail.attachments)
    ? mail.attachments.length
    : 0;

  const gmailLabelsHeader = mail.headers.get('x-gmail-labels');
  const labelsStr =
    typeof gmailLabelsHeader === 'string' ? gmailLabelsHeader.toLowerCase() : '';
  const isInboxLike =
    !labelsStr ||
    labelsStr.includes('inbox') ||
    labelsStr.includes('boîte de réception') ||
    (sourceHint ? sourceHint.toLowerCase().includes('inbox') : true);
  const unread = labelsStr.includes('unread');

  const recipientCandidates: string[] = [];
  const deliveredTo = mail.headers.get('delivered-to');
  if (typeof deliveredTo === 'string' && deliveredTo.includes('@')) {
    const p = parseFromHeader(deliveredTo);
    if (p.email) recipientCandidates.push(p.email);
  }
  const toVal = mail.to;
  const toList = Array.isArray(toVal) ? toVal : toVal ? [toVal] : [];
  for (const addrObj of toList) {
    for (const item of addrObj.value || []) {
      if (item.address && item.address.includes('@')) {
        recipientCandidates.push(item.address.trim().toLowerCase());
      }
    }
  }

  return {
    parsed: {
      id: `arc-${idx + 1}`,
      fromName: parsedFrom.displayName || parsedFrom.email || 'Expéditeur inconnu',
      fromEmail: parsedFrom.email,
      fromDomain: parsedFrom.domain,
      subject,
      hasUnsubscribe,
      dateStr,
      timestamp: ts,
      unread,
      snippet: cleanBody.slice(0, 200),
      bodyPreview: cleanBody || undefined,
      hasAttachments: attachmentCount > 0,
      attachmentCount,
      isInboxLike,
    },
    recipientCandidates,
  };
}

export async function importEmailArchiveSession(input: {
  buffer: Buffer;
  fileName: string;
  requestedEmail?: string;
}): Promise<ExternalMailSessionInfo> {
  cleanupExpiredArchiveSessions();
  while (archiveMailSessions.size >= MAX_ARCHIVE_SESSIONS) {
    const oldestKey = archiveMailSessions.keys().next().value;
    if (!oldestKey) break;
    archiveMailSessions.delete(oldestKey);
  }

  const fileName = (input.fileName || 'archive').trim();
  const lowerName = fileName.toLowerCase();
  const rawBuffers: Array<{ buf: Buffer; sourceHint?: string }> = [];

  if (lowerName.endsWith('.zip')) {
    const zip = await JSZip.loadAsync(input.buffer);
    const entries = Object.values(zip.files).filter((entry) => !entry.dir);
    if (entries.length > MAX_ZIP_ENTRIES) {
      throw new Error(
        `Archive ZIP trop volumineuse (${entries.length} fichiers, max ${MAX_ZIP_ENTRIES}).`
      );
    }

    let cumulativeBytes = 0;
    for (const entry of entries) {
      if (rawBuffers.length >= MAX_ARCHIVE_MESSAGES) break;
      const entryLower = entry.name.toLowerCase();
      if (!entryLower.endsWith('.eml') && !entryLower.endsWith('.mbox')) {
        continue;
      }
      const buf = await entry.async('nodebuffer');
      cumulativeBytes += buf.byteLength;
      if (cumulativeBytes > MAX_ZIP_DECOMPRESSED_BYTES) {
        throw new Error(
          'Archive décompressée trop volumineuse (limite de sécurité 45 Mo dépassée).'
        );
      }
      if (entryLower.endsWith('.mbox')) {
        const split = splitMboxMessages(buf.toString('utf8'));
        for (const msgBuf of split) {
          if (rawBuffers.length >= MAX_ARCHIVE_MESSAGES) break;
          rawBuffers.push({ buf: msgBuf, sourceHint: entry.name });
        }
      } else {
        rawBuffers.push({ buf, sourceHint: entry.name });
      }
    }
  } else if (lowerName.endsWith('.mbox')) {
    const split = splitMboxMessages(input.buffer.toString('utf8'));
    for (const msgBuf of split) {
      if (rawBuffers.length >= MAX_ARCHIVE_MESSAGES) break;
      rawBuffers.push({ buf: msgBuf, sourceHint: fileName });
    }
  } else if (lowerName.endsWith('.eml')) {
    rawBuffers.push({ buf: input.buffer, sourceHint: fileName });
  } else {
    throw new Error(
      'Format non pris en charge. Importez un fichier .mbox (Google Takeout, Thunderbird, Apple Mail), .eml ou .zip contenant des .eml/.mbox.'
    );
  }

  if (rawBuffers.length === 0) {
    throw new Error(
      'Aucun e-mail (.eml ou .mbox) exploitable trouvé dans cette archive.'
    );
  }

  const messages: ParsedArchiveMessage[] = [];
  const recipientCounts = new Map<string, number>();

  for (let i = 0; i < rawBuffers.length; i += 1) {
    const item = rawBuffers[i];
    const parsedResult = await parseSingleEmailBuffer(
      item.buf,
      i,
      item.sourceHint
    );
    if (!parsedResult) continue;
    messages.push(parsedResult.parsed);
    for (const cand of parsedResult.recipientCandidates) {
      recipientCounts.set(cand, (recipientCounts.get(cand) || 0) + 1);
    }
  }

  if (messages.length === 0) {
    throw new Error('Impossible d’analyser les en-têtes e-mail de cette archive.');
  }

  let resolvedEmail = '';
  if (input.requestedEmail && input.requestedEmail.trim()) {
    resolvedEmail = extractValidEmail(input.requestedEmail);
  } else {
    const topRecipient = Array.from(recipientCounts.entries()).sort(
      (a, b) => b[1] - a[1]
    )[0]?.[0];
    resolvedEmail = topRecipient || 'archive@local.export';
  }

  const normalizedEmail = normalizeEmailForCompare(resolvedEmail);
  for (const [existingId, rec] of archiveMailSessions.entries()) {
    if (rec.normalizedEmail === normalizedEmail) {
      archiveMailSessions.delete(existingId);
    }
  }

  const sessionId = crypto.randomBytes(24).toString('hex');
  const now = Date.now();
  const providerLabel = `Archive sans mot de passe (${fileName.slice(0, 32)})`;

  messages.sort((a, b) => b.timestamp - a.timestamp);
  const unreadTotal = messages.filter((m) => m.unread).length;

  archiveMailSessions.set(sessionId, {
    sessionId,
    email: resolvedEmail,
    normalizedEmail,
    fileName,
    providerLabel,
    messages,
    connectedAt: now,
    lastUsedAt: now,
    expiresAt: now + ARCHIVE_SESSION_TTL_MS,
  });

  return {
    sessionId,
    email: resolvedEmail,
    providerLabel,
    authMethod: 'archive',
    imapHost: 'archive-import',
    imapPort: 0,
    connectedAt: now,
    messagesTotal: messages.length,
    unreadTotal,
  };
}

export function getArchiveSessionForEmail(
  email: string | undefined,
  sessionMap?: Record<string, string>
): ArchiveMailSessionRecord | null {
  cleanupExpiredArchiveSessions();
  if (!sessionMap) return null;
  const targetNorm = email ? normalizeEmailForCompare(email) : null;

  if (targetNorm) {
    for (const [k, sid] of Object.entries(sessionMap)) {
      if (normalizeEmailForCompare(k) !== targetNorm) continue;
      const rec = archiveMailSessions.get(sid);
      if (rec) {
        rec.lastUsedAt = Date.now();
        return rec;
      }
    }
    return null;
  }

  for (const sid of Object.values(sessionMap)) {
    const rec = archiveMailSessions.get(sid);
    if (rec) {
      rec.lastUsedAt = Date.now();
      return rec;
    }
  }
  return null;
}

export function deleteArchiveSession(sessionId: string): boolean {
  return archiveMailSessions.delete(sessionId);
}

export function scanAuthenticatedPlatformsFromArchive(
  session: ArchiveMailSessionRecord,
  requestedEmail?: string
): GmailPlatformInventoryResult {
  const platformMap = new Map<
    string,
    GmailPlatformEntry & { bestWeight: number }
  >();

  for (const msg of session.messages) {
    if (!msg.fromDomain) continue;
    if (
      msg.fromEmail &&
      normalizeEmailForCompare(msg.fromEmail) === session.normalizedEmail
    ) {
      continue;
    }

    const { signal, weight } = classifyPlatformSignal(msg.subject, msg.hasUnsubscribe);
    const rootDomain = extractRootDomain(msg.fromDomain);
    const serviceName = cleanServiceDisplayName(msg.fromName, msg.fromDomain);
    const ts = msg.timestamp;

    const existing = platformMap.get(rootDomain);
    if (!existing) {
      platformMap.set(rootDomain, {
        serviceName,
        domain: rootDomain,
        signalType: signal,
        emailCount: 1,
        firstSeenAt: ts,
        lastSeenAt: ts,
        sampleSubject: msg.subject ? msg.subject.slice(0, 120) : undefined,
        bestWeight: weight,
      });
    } else {
      existing.emailCount += 1;
      existing.firstSeenAt = Math.min(existing.firstSeenAt ?? ts, ts);
      if (ts >= (existing.lastSeenAt ?? 0)) {
        existing.lastSeenAt = ts;
        if (msg.subject) existing.sampleSubject = msg.subject.slice(0, 120);
      }
      if (weight > existing.bestWeight) {
        existing.signalType = signal;
        existing.bestWeight = weight;
      }
    }
  }

  const platforms = Array.from(platformMap.values())
    .sort((a, b) => {
      if (b.bestWeight !== a.bestWeight) return b.bestWeight - a.bestWeight;
      if (b.emailCount !== a.emailCount) return b.emailCount - a.emailCount;
      return (b.lastSeenAt ?? 0) - (a.lastSeenAt ?? 0);
    })
    .map(({ bestWeight: _bw, ...entry }) => entry);

  return {
    requestedEmail: requestedEmail?.trim().toLowerCase() || session.email,
    verifiedEmail: session.email,
    providerKind: 'archive',
    providerLabel: session.providerLabel,
    scannedMessagesCount: session.messages.length,
    totalMessagesInAccount: session.messages.length,
    platforms,
    generatedAt: Date.now(),
  };
}

export function inventoryArchiveInbox(
  session: ArchiveMailSessionRecord,
  options: {
    query?: string;
    maxResults?: number;
    pageToken?: string;
  } = {}
): GmailInboxInventoryResult {
  const desiredMax = Math.min(Math.max(Number(options.maxResults) || 50, 1), 150);
  const offset = options.pageToken?.startsWith('offset:')
    ? Math.max(0, Number(options.pageToken.slice(7)) || 0)
    : 0;
  const extraQuery = (options.query || '').trim().toLowerCase();

  let filtered = session.messages.filter((m) => m.isInboxLike);
  if (extraQuery) {
    if (/^(is:unread|unread|non\s*lus?)$/i.test(extraQuery)) {
      filtered = filtered.filter((m) => m.unread);
    } else {
      const cleanTerm = extraQuery.replace(/^from:/i, '').trim();
      filtered = filtered.filter(
        (m) =>
          m.fromEmail.toLowerCase().includes(cleanTerm) ||
          m.fromName.toLowerCase().includes(cleanTerm) ||
          m.subject.toLowerCase().includes(cleanTerm) ||
          m.snippet.toLowerCase().includes(cleanTerm)
      );
    }
  }

  const pageItems = filtered.slice(offset, offset + desiredMax);
  const nextPageToken =
    offset + desiredMax < filtered.length
      ? `offset:${offset + desiredMax}`
      : undefined;

  const messages: GmailInboxMessageSummary[] = pageItems.map((m) => ({
    id: m.id,
    threadId: `arc-thread-${m.id}`,
    fromName: m.fromName,
    fromEmail: m.fromEmail,
    subject: m.subject,
    snippet: m.snippet,
    bodyPreview: m.bodyPreview,
    date: m.dateStr,
    timestamp: m.timestamp,
    unread: m.unread,
    labels: m.unread ? ['UNREAD'] : [],
    categoryLabel: m.unread ? 'Non lu · Archive importée' : 'Archive importée',
    hasAttachments: m.hasAttachments,
    attachmentCount: m.attachmentCount,
  }));

  return {
    verifiedEmail: session.email,
    providerKind: 'archive',
    providerLabel: session.providerLabel,
    query: extraQuery || undefined,
    totalInboxMessages: filtered.length,
    unreadInboxMessages: filtered.filter((m) => m.unread).length,
    scannedCount: messages.length,
    messages,
    nextPageToken,
    generatedAt: Date.now(),
  };
}

// --- Passwordless JMAP Read-Only API Token (Fastmail / Stalwart / JMAP servers) ---

async function validateHttpsJmapUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('URL JMAP invalide.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Seules les URL JMAP sécurisées HTTPS sont autorisées.');
  }
  await validateImapHostPublic(parsed.hostname);
  return parsed;
}

export async function createJmapTokenSession(input: {
  email: string;
  token: string;
  jmapBaseUrl?: string;
}): Promise<ExternalMailSessionInfo> {
  cleanupExpiredJmapSessions();
  while (jmapMailSessions.size >= MAX_JMAP_SESSIONS) {
    const oldestKey = jmapMailSessions.keys().next().value;
    if (!oldestKey) break;
    jmapMailSessions.delete(oldestKey);
  }

  const email = extractValidEmail(input.email);
  const token = (input.token || '').trim();
  if (!token) {
    throw new Error('Jeton API lecture seule requis.');
  }

  const provider = await detectEmailProviderInfo(email);
  const defaultOrigin =
    email.endsWith('@fastmail.com') ||
    email.endsWith('@fastmail.fm') ||
    provider.mxHosts.some((h) => h.includes('messagingengine.com'))
      ? 'https://api.fastmail.com/.well-known/jmap'
      : `https://${provider.domain}/.well-known/jmap`;

  const rawEndpoint = input.jmapBaseUrl?.trim() || defaultOrigin;
  const parsedUrl = await validateHttpsJmapUrl(
    rawEndpoint.endsWith('/.well-known/jmap') || rawEndpoint.includes('/jmap')
      ? rawEndpoint
      : `${rawEndpoint.replace(/\/+$/, '')}/.well-known/jmap`
  );

  const sessionRes = await fetch(parsedUrl.toString(), {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(10000),
  });
  if (sessionRes.status === 401 || sessionRes.status === 403) {
    throw new GmailAuthError({
      status: 401,
      reason: 'token_expired',
      requestedEmail: email,
      providerKind: 'jmap',
      message:
        'Jeton JMAP refusé ou expiré. Vérifiez que le jeton API possède la permission lecture seule Mail.',
    });
  }
  if (!sessionRes.ok) {
    throw new Error(
      `Découverte JMAP impossible (${sessionRes.status}) sur ${parsedUrl.hostname}.`
    );
  }

  const sessionJson = (await sessionRes.json()) as {
    apiUrl?: string;
    primaryAccounts?: Record<string, string>;
    username?: string;
  };
  const apiUrlRaw = sessionJson.apiUrl;
  const accountId = sessionJson.primaryAccounts?.['urn:ietf:params:jmap:mail'];
  if (!apiUrlRaw || !accountId) {
    throw new Error('Ce serveur JMAP ne expose pas de boîte mail exploitable.');
  }
  const validatedApiUrl = await validateHttpsJmapUrl(apiUrlRaw);

  const normalizedEmail = normalizeEmailForCompare(email);
  for (const [existingId, rec] of jmapMailSessions.entries()) {
    if (rec.normalizedEmail === normalizedEmail) {
      jmapMailSessions.delete(existingId);
    }
  }

  const sessionId = crypto.randomBytes(24).toString('hex');
  const now = Date.now();
  const providerLabel = `${provider.providerLabel} (Jeton JMAP)`;

  jmapMailSessions.set(sessionId, {
    sessionId,
    email,
    normalizedEmail,
    providerLabel,
    apiUrl: validatedApiUrl.toString(),
    accountId,
    token,
    connectedAt: now,
    lastUsedAt: now,
    expiresAt: now + JMAP_SESSION_TTL_MS,
  });

  return {
    sessionId,
    email,
    providerLabel,
    authMethod: 'jmap_token',
    imapHost: validatedApiUrl.hostname,
    imapPort: 443,
    connectedAt: now,
  };
}

export function getJmapSessionForEmail(
  email: string | undefined,
  sessionMap?: Record<string, string>
): JmapMailSessionRecord | null {
  cleanupExpiredJmapSessions();
  if (!sessionMap) return null;
  const targetNorm = email ? normalizeEmailForCompare(email) : null;
  if (targetNorm) {
    for (const [k, sid] of Object.entries(sessionMap)) {
      if (normalizeEmailForCompare(k) !== targetNorm) continue;
      const rec = jmapMailSessions.get(sid);
      if (rec) {
        rec.lastUsedAt = Date.now();
        return rec;
      }
    }
    return null;
  }
  for (const sid of Object.values(sessionMap)) {
    const rec = jmapMailSessions.get(sid);
    if (rec) {
      rec.lastUsedAt = Date.now();
      return rec;
    }
  }
  return null;
}

export function deleteJmapSession(sessionId: string): boolean {
  return jmapMailSessions.delete(sessionId);
}

async function callJmapApi(
  session: JmapMailSessionRecord,
  methodCalls: unknown[]
): Promise<{ methodResponses?: Array<[string, Record<string, unknown>, string]> }> {
  const res = await fetch(session.apiUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      using: ['urn:ietf:params:jmap:core', 'urn:ietf:params:jmap:mail'],
      methodCalls,
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (res.status === 401 || res.status === 403) {
    throw new GmailAuthError({
      status: 401,
      reason: 'token_expired',
      requestedEmail: session.email,
      providerKind: 'jmap',
      message: `Jeton JMAP expiré pour ${session.email}.`,
    });
  }
  if (!res.ok) {
    throw new Error(`Erreur requête JMAP (${res.status}).`);
  }
  return (await res.json()) as {
    methodResponses?: Array<[string, Record<string, unknown>, string]>;
  };
}

export async function scanAuthenticatedPlatformsFromJmap(
  session: JmapMailSessionRecord,
  requestedEmail?: string
): Promise<GmailPlatformInventoryResult> {
  const resp = await callJmapApi(session, [
    [
      'Email/query',
      {
        accountId: session.accountId,
        sort: [{ property: 'receivedAt', isAscending: false }],
        limit: 180,
      },
      'q0',
    ],
    [
      'Email/get',
      {
        accountId: session.accountId,
        '#ids': { resultOf: 'q0', name: 'Email/query', path: '/ids' },
        properties: [
          'id',
          'from',
          'subject',
          'receivedAt',
          'header:list-unsubscribe:asText',
        ],
      },
      'g0',
    ],
  ]);

  const getResp = resp.methodResponses?.find(([name]) => name === 'Email/get')?.[1];
  const items = Array.isArray(getResp?.list)
    ? (getResp.list as Array<Record<string, unknown>>)
    : [];

  const platformMap = new Map<
    string,
    GmailPlatformEntry & { bestWeight: number }
  >();

  for (const item of items) {
    const fromArr = Array.isArray(item.from)
      ? (item.from as Array<{ name?: string; email?: string }>)
      : [];
    const firstFrom = fromArr[0];
    const rawFrom = firstFrom?.email
      ? `${firstFrom.name ? `"${firstFrom.name}" ` : ''}<${firstFrom.email}>`
      : '';
    const parsedFrom = parseFromHeader(rawFrom);
    if (!parsedFrom.domain) continue;
    if (
      parsedFrom.email &&
      normalizeEmailForCompare(parsedFrom.email) === session.normalizedEmail
    ) {
      continue;
    }

    const subject = typeof item.subject === 'string' ? item.subject : '';
    const hasUnsubscribe = Boolean(item['header:list-unsubscribe:asText']);
    const { signal, weight } = classifyPlatformSignal(subject, hasUnsubscribe);
    const ts =
      typeof item.receivedAt === 'string'
        ? Date.parse(item.receivedAt) || Date.now()
        : Date.now();
    const rootDomain = extractRootDomain(parsedFrom.domain);
    const serviceName = cleanServiceDisplayName(
      parsedFrom.displayName,
      parsedFrom.domain
    );

    const existing = platformMap.get(rootDomain);
    if (!existing) {
      platformMap.set(rootDomain, {
        serviceName,
        domain: rootDomain,
        signalType: signal,
        emailCount: 1,
        firstSeenAt: ts,
        lastSeenAt: ts,
        sampleSubject: subject ? subject.slice(0, 120) : undefined,
        bestWeight: weight,
      });
    } else {
      existing.emailCount += 1;
      existing.firstSeenAt = Math.min(existing.firstSeenAt ?? ts, ts);
      if (ts >= (existing.lastSeenAt ?? 0)) {
        existing.lastSeenAt = ts;
        if (subject) existing.sampleSubject = subject.slice(0, 120);
      }
      if (weight > existing.bestWeight) {
        existing.signalType = signal;
        existing.bestWeight = weight;
      }
    }
  }

  const platforms = Array.from(platformMap.values())
    .sort((a, b) => {
      if (b.bestWeight !== a.bestWeight) return b.bestWeight - a.bestWeight;
      if (b.emailCount !== a.emailCount) return b.emailCount - a.emailCount;
      return (b.lastSeenAt ?? 0) - (a.lastSeenAt ?? 0);
    })
    .map(({ bestWeight: _bw, ...entry }) => entry);

  return {
    requestedEmail: requestedEmail?.trim().toLowerCase() || session.email,
    verifiedEmail: session.email,
    providerKind: 'jmap',
    providerLabel: session.providerLabel,
    scannedMessagesCount: items.length,
    totalMessagesInAccount: items.length,
    platforms,
    generatedAt: Date.now(),
  };
}

export async function inventoryJmapInbox(
  session: JmapMailSessionRecord,
  options: {
    query?: string;
    maxResults?: number;
    pageToken?: string;
  } = {}
): Promise<GmailInboxInventoryResult> {
  const desiredMax = Math.min(Math.max(Number(options.maxResults) || 50, 1), 150);
  const offset = options.pageToken?.startsWith('offset:')
    ? Math.max(0, Number(options.pageToken.slice(7)) || 0)
    : 0;
  const extraQuery = (options.query || '').trim();

  const mbResp = await callJmapApi(session, [
    [
      'Mailbox/get',
      { accountId: session.accountId, properties: ['id', 'role', 'totalEmails', 'unreadEmails'] },
      'm0',
    ],
  ]);
  const mbList = Array.isArray(mbResp.methodResponses?.[0]?.[1]?.list)
    ? (mbResp.methodResponses[0][1].list as Array<{
        id: string;
        role?: string;
        totalEmails?: number;
        unreadEmails?: number;
      }>)
    : [];
  const inboxMb = mbList.find((m) => m.role === 'inbox');

  const filter: Record<string, unknown> = {};
  if (inboxMb?.id) filter.inMailbox = inboxMb.id;
  if (extraQuery) {
    if (/^(is:unread|unread|non\s*lus?)$/i.test(extraQuery)) {
      filter.notKeyword = '$seen';
    } else if (/^from:/i.test(extraQuery)) {
      filter.from = extraQuery.replace(/^from:/i, '').trim();
    } else {
      filter.text = extraQuery;
    }
  }

  const resp = await callJmapApi(session, [
    [
      'Email/query',
      {
        accountId: session.accountId,
        filter,
        sort: [{ property: 'receivedAt', isAscending: false }],
        position: offset,
        limit: desiredMax,
        calculateTotal: true,
      },
      'q0',
    ],
    [
      'Email/get',
      {
        accountId: session.accountId,
        '#ids': { resultOf: 'q0', name: 'Email/query', path: '/ids' },
        properties: [
          'id',
          'threadId',
          'from',
          'subject',
          'receivedAt',
          'preview',
          'hasAttachment',
          'keywords',
        ],
      },
      'g0',
    ],
  ]);

  const qResp = resp.methodResponses?.find(([name]) => name === 'Email/query')?.[1];
  const gResp = resp.methodResponses?.find(([name]) => name === 'Email/get')?.[1];
  const totalQuery = typeof qResp?.total === 'number' ? qResp.total : 0;
  const items = Array.isArray(gResp?.list)
    ? (gResp.list as Array<Record<string, unknown>>)
    : [];

  const messages: GmailInboxMessageSummary[] = items.map((item, i) => {
    const fromArr = Array.isArray(item.from)
      ? (item.from as Array<{ name?: string; email?: string }>)
      : [];
    const firstFrom = fromArr[0];
    const rawFrom = firstFrom?.email
      ? `${firstFrom.name ? `"${firstFrom.name}" ` : ''}<${firstFrom.email}>`
      : '';
    const parsedFrom = parseFromHeader(rawFrom);
    const keywords =
      item.keywords && typeof item.keywords === 'object'
        ? (item.keywords as Record<string, boolean>)
        : {};
    const unread = !keywords['$seen'];
    const ts =
      typeof item.receivedAt === 'string'
        ? Date.parse(item.receivedAt) || Date.now()
        : Date.now();
    const dateStr =
      typeof item.receivedAt === 'string'
        ? new Date(item.receivedAt).toUTCString()
        : '';
    const preview =
      typeof item.preview === 'string'
        ? stripHtmlTagsSafely(item.preview).replace(/\s+/g, ' ').trim()
        : '';

    return {
      id: `jmap-${String(item.id || i)}`,
      threadId: String(item.threadId || item.id || i),
      fromName: parsedFrom.displayName || parsedFrom.email || 'Expéditeur inconnu',
      fromEmail: parsedFrom.email,
      subject: typeof item.subject === 'string' ? item.subject : '(Sans objet)',
      snippet: preview.slice(0, 200),
      bodyPreview: preview.slice(0, 420) || undefined,
      date: dateStr,
      timestamp: ts,
      unread,
      labels: unread ? ['UNREAD'] : [],
      categoryLabel: unread ? 'Non lu · Boîte de réception' : 'Boîte de réception',
      hasAttachments: Boolean(item.hasAttachment),
      attachmentCount: item.hasAttachment ? 1 : 0,
    };
  });

  const nextPageToken =
    offset + messages.length < totalQuery
      ? `offset:${offset + messages.length}`
      : undefined;

  return {
    verifiedEmail: session.email,
    providerKind: 'jmap',
    providerLabel: session.providerLabel,
    query: extraQuery || undefined,
    totalInboxMessages: inboxMb?.totalEmails ?? totalQuery,
    unreadInboxMessages: inboxMb?.unreadEmails ?? 0,
    scannedCount: messages.length,
    messages,
    nextPageToken,
    generatedAt: Date.now(),
  };
}

// --- Passwordless Public Email OSINT Footprint Discovery (0 password, 0 auth) ---

export async function inspectEmailPublicFootprint(
  rawEmail: string
): Promise<EmailPublicFootprintResult> {
  const email = extractValidEmail(rawEmail);
  const provider = await detectEmailProviderInfo(email);
  const sha256Email = crypto
    .createHash('sha256')
    .update(email, 'utf8')
    .digest('hex');

  const signals: EmailPublicFootprintSignal[] = [
    {
      source: 'DNS MX',
      label: `Fournisseur de messagerie : ${provider.providerLabel}`,
      details:
        provider.mxHosts.length > 0
          ? `Serveurs MX : ${provider.mxHosts.slice(0, 3).join(', ')}`
          : `Domaine : ${provider.domain}`,
    },
  ];

  // 1. Gravatar / Automattic / WordPress public profile lookup
  let gravatarResult: EmailPublicFootprintResult['gravatar'] | undefined;
  try {
    const gRes = await fetch(`https://www.gravatar.com/${sha256Email}.json`, {
      headers: { Accept: 'application/json', 'User-Agent': 'Sora-Workspace-OSINT/1.0' },
      signal: AbortSignal.timeout(3500),
    });
    if (gRes.ok) {
      const gJson = (await gRes.json().catch(() => null)) as {
        entry?: Array<{
          displayName?: string;
          profileUrl?: string;
          accounts?: Array<{
            shortname?: string;
            url?: string;
            display?: string;
          }>;
        }>;
      } | null;
      const entry = gJson?.entry?.[0];
      if (entry) {
        const accounts = Array.isArray(entry.accounts)
          ? entry.accounts
              .filter((a) => a.shortname || a.url)
              .map((a) => ({
                shortname: a.shortname || 'compte',
                url: a.url,
                display: a.display,
              }))
          : [];
        gravatarResult = {
          displayName: entry.displayName,
          profileUrl: entry.profileUrl,
          accounts,
        };
        signals.push({
          source: 'Gravatar / Automattic',
          label: `Profil public Gravatar trouvé${entry.displayName ? ` (${entry.displayName})` : ''}`,
          url: entry.profileUrl,
          details:
            accounts.length > 0
              ? `Comptes publics liés : ${accounts.map((a) => a.shortname).join(', ')}`
              : 'Profil Gravatar / WordPress.com actif',
        });
        for (const acc of accounts) {
          signals.push({
            source: `Gravatar (${acc.shortname})`,
            label: acc.display || acc.shortname,
            url: acc.url,
          });
        }
      }
    }
  } catch {
    // ignore Gravatar timeout/network failures
  }

  // 2. Public GitHub account search by email
  const githubAccounts: Array<{ login: string; htmlUrl: string }> = [];
  try {
    const ghRes = await fetch(
      `https://api.github.com/search/users?q=${encodeURIComponent(`${email} in:email`)}&per_page=5`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'Sora-Workspace-OSINT/1.0',
        },
        signal: AbortSignal.timeout(3500),
      }
    );
    if (ghRes.ok) {
      const ghData = (await ghRes.json().catch(() => null)) as {
        items?: Array<{ login?: string; html_url?: string }>;
      } | null;
      for (const item of ghData?.items || []) {
        if (item.login && item.html_url) {
          githubAccounts.push({ login: item.login, htmlUrl: item.html_url });
          signals.push({
            source: 'GitHub',
            label: `Compte public GitHub : @${item.login}`,
            url: item.html_url,
          });
        }
      }
    }
  } catch {
    // ignore GitHub rate limit / timeout
  }

  // 3. Public OpenPGP keyserver lookup (keys.openpgp.org)
  let openPgpKeyFound = false;
  let openPgpLookupUrl: string | undefined;
  try {
    const pgpUrl = `https://keys.openpgp.org/vks/v1/by-email/${encodeURIComponent(email)}`;
    const pgpRes = await fetch(pgpUrl, {
      headers: { 'User-Agent': 'Sora-Workspace-OSINT/1.0' },
      signal: AbortSignal.timeout(3500),
    });
    if (pgpRes.ok) {
      openPgpKeyFound = true;
      openPgpLookupUrl = pgpUrl;
      signals.push({
        source: 'OpenPGP',
        label: 'Clé publique OpenPGP vérifiée sur keys.openpgp.org',
        url: pgpUrl,
      });
    }
  } catch {
    // ignore OpenPGP timeout
  }

  return {
    email,
    domain: provider.domain,
    providerLabel: provider.providerLabel,
    mxHosts: provider.mxHosts,
    gravatar: gravatarResult,
    githubAccounts,
    openPgpKeyFound,
    openPgpLookupUrl,
    signals,
    generatedAt: Date.now(),
  };
}
