import crypto from 'node:crypto';
import type {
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

const MS_AUTHORIZE_URL =
  'https://login.microsoftonline.com/common/oauth2/v2.0/authorize';
const MS_TOKEN_URL =
  'https://login.microsoftonline.com/common/oauth2/v2.0/token';
const MS_GRAPH_BASE = 'https://graph.microsoft.com/v1.0';
const MS_SCOPE = 'openid profile email User.Read Mail.Read';

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_SESSIONS = 5000;

export const MS_STATE_COOKIE_NAME = 'oauth_ms_state_nonce';
export const MS_SESSION_COOKIE_NAME = 'oauth_ms_session';

interface PendingMsStateEntry {
  nonceHash: string;
  codeVerifier: string;
  expiresAt: number;
}

export interface MicrosoftMailSessionRecord {
  sessionId: string;
  accessToken: string;
  email: string;
  normalizedEmail: string;
  displayName?: string;
  connectedAt: number;
  lastUsedAt: number;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __soraMsPendingStates?: Map<string, PendingMsStateEntry>;
  __soraMsMailSessions?: Map<string, MicrosoftMailSessionRecord>;
};

const pendingMsStates = (globalStore.__soraMsPendingStates ??= new Map());
const msMailSessions = (globalStore.__soraMsMailSessions ??= new Map());

function getAppUrl(): string {
  const raw =
    process.env['APP_URL']?.trim() ||
    process.env['RENDER_EXTERNAL_URL']?.trim() ||
    'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getMicrosoftRedirectUri(
  callbackPath = '/auth/microsoft/callback'
): string {
  return `${getAppUrl()}${callbackPath}`;
}

export function getMissingMicrosoftEnvVars(): string[] {
  const missing: string[] = [];
  if (!process.env['MICROSOFT_CLIENT_ID']?.trim()) {
    missing.push('MICROSOFT_CLIENT_ID');
  }
  if (!process.env['MICROSOFT_CLIENT_SECRET']?.trim()) {
    missing.push('MICROSOFT_CLIENT_SECRET');
  }
  return missing;
}

export function isMicrosoftOAuthConfigured(): boolean {
  return getMissingMicrosoftEnvVars().length === 0;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function sha256Base64Url(value: string): string {
  return crypto
    .createHash('sha256')
    .update(value, 'utf8')
    .digest('base64url');
}

export function createMicrosoftOAuthUrl(loginHint?: string): {
  url: string;
  nonce: string;
  redirectUri: string;
} {
  const clientId = process.env['MICROSOFT_CLIENT_ID']?.trim();
  if (!clientId || !isMicrosoftOAuthConfigured()) {
    throw new Error(
      'Microsoft OAuth non configuré sur le serveur (MICROSOFT_CLIENT_ID et MICROSOFT_CLIENT_SECRET requis).'
    );
  }

  const now = Date.now();
  for (const [key, entry] of pendingMsStates.entries()) {
    if (entry.expiresAt <= now) pendingMsStates.delete(key);
  }
  while (pendingMsStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingMsStates.keys().next().value;
    if (!oldestKey) break;
    pendingMsStates.delete(oldestKey);
  }

  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = sha256Base64Url(codeVerifier);

  pendingMsStates.set(state, {
    nonceHash: sha256Hex(nonce),
    codeVerifier,
    expiresAt: now + STATE_TTL_MS,
  });

  const redirectUri = getMicrosoftRedirectUri();
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    response_mode: 'query',
    scope: MS_SCOPE,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  if (loginHint && loginHint.trim().includes('@')) {
    params.set('login_hint', loginHint.trim().toLowerCase());
  }

  return {
    url: `${MS_AUTHORIZE_URL}?${params.toString()}`,
    nonce,
    redirectUri,
  };
}

export function consumeMicrosoftOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined
): string | null {
  if (!incomingState || !cookieNonce) return null;
  const entry = pendingMsStates.get(incomingState);
  if (!entry) return null;
  pendingMsStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return null;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  if (
    expectedBuf.length !== actualBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, actualBuf)
  ) {
    return null;
  }
  return entry.codeVerifier;
}

function cleanupExpiredMsSessions(): void {
  const now = Date.now();
  for (const [sid, rec] of msMailSessions.entries()) {
    if (rec.expiresAt <= now) {
      msMailSessions.delete(sid);
    }
  }
}

export async function fetchMicrosoftGraphMe(accessToken: string): Promise<{
  email: string;
  displayName?: string;
}> {
  const res = await fetch(
    `${MS_GRAPH_BASE}/me?$select=mail,userPrincipalName,displayName`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    }
  );
  if (!res.ok) {
    throw new GmailAuthError({
      status: 401,
      reason: 'token_expired',
      providerKind: 'microsoft',
      providerLabel: 'Microsoft Outlook / 365 (OAuth)',
      message: 'Session Microsoft expirée ou refusée. Reconnectez votre compte Microsoft.',
    });
  }
  const data = (await res.json()) as {
    mail?: string;
    userPrincipalName?: string;
    displayName?: string;
  };
  const email = (data.mail || data.userPrincipalName || '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new Error('Impossible de déterminer l’adresse e-mail du compte Microsoft.');
  }
  return {
    email,
    displayName: data.displayName?.trim() || undefined,
  };
}

export function saveMicrosoftMailSession(
  accessToken: string,
  email: string,
  displayName?: string
): ExternalMailSessionInfo {
  cleanupExpiredMsSessions();
  while (msMailSessions.size >= MAX_SESSIONS) {
    const oldestKey = msMailSessions.keys().next().value;
    if (!oldestKey) break;
    msMailSessions.delete(oldestKey);
  }

  const normalizedEmail = normalizeEmailForCompare(email);
  for (const [existingId, existingRec] of msMailSessions.entries()) {
    if (existingRec.normalizedEmail === normalizedEmail) {
      msMailSessions.delete(existingId);
    }
  }

  const sessionId = crypto.randomBytes(24).toString('hex');
  const now = Date.now();
  const record: MicrosoftMailSessionRecord = {
    sessionId,
    accessToken,
    email: email.trim().toLowerCase(),
    normalizedEmail,
    displayName,
    connectedAt: now,
    lastUsedAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  msMailSessions.set(sessionId, record);

  return {
    sessionId,
    email: record.email,
    providerLabel: 'Microsoft Outlook / 365 (OAuth)',
    authMethod: 'microsoft_oauth',
    imapHost: 'graph.microsoft.com',
    imapPort: 443,
    connectedAt: now,
  };
}

export async function exchangeMicrosoftCodeForSession(
  code: string,
  codeVerifier: string
): Promise<ExternalMailSessionInfo> {
  const clientId = process.env['MICROSOFT_CLIENT_ID']?.trim() || '';
  const clientSecret = process.env['MICROSOFT_CLIENT_SECRET']?.trim() || '';
  const redirectUri = getMicrosoftRedirectUri();

  const tokenResp = await fetch(MS_TOKEN_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
      scope: MS_SCOPE,
    }),
    signal: AbortSignal.timeout(12000),
  });

  const tokenData = (await tokenResp.json().catch(() => ({}))) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!tokenResp.ok || !tokenData.access_token) {
    throw new Error(
      tokenData.error_description ||
        tokenData.error ||
        'Échec de l’échange du jeton Microsoft.'
    );
  }

  const profile = await fetchMicrosoftGraphMe(tokenData.access_token);
  return saveMicrosoftMailSession(
    tokenData.access_token,
    profile.email,
    profile.displayName
  );
}

export function getMicrosoftSession(
  sessionId: string | undefined
): MicrosoftMailSessionRecord | null {
  cleanupExpiredMsSessions();
  if (!sessionId) return null;
  const rec = msMailSessions.get(sessionId);
  if (!rec) return null;
  if (rec.expiresAt <= Date.now()) {
    msMailSessions.delete(sessionId);
    return null;
  }
  rec.lastUsedAt = Date.now();
  return rec;
}

export function getMicrosoftSessionForEmail(
  email: string | undefined,
  sessionMap?: Record<string, string>,
  cookieSid?: string
): MicrosoftMailSessionRecord | null {
  cleanupExpiredMsSessions();
  const targetNorm = email ? normalizeEmailForCompare(email) : null;

  if (targetNorm && sessionMap) {
    for (const [k, sid] of Object.entries(sessionMap)) {
      if (normalizeEmailForCompare(k) !== targetNorm) continue;
      const rec = getMicrosoftSession(sid);
      if (rec) return rec;
    }
  }

  if (cookieSid) {
    const cookieRec = getMicrosoftSession(cookieSid);
    if (cookieRec) {
      if (!targetNorm || cookieRec.normalizedEmail === targetNorm) {
        return cookieRec;
      }
    }
  }

  if (!targetNorm && sessionMap) {
    for (const sid of Object.values(sessionMap)) {
      const rec = getMicrosoftSession(sid);
      if (rec) return rec;
    }
  }

  return null;
}

export function deleteMicrosoftSession(sessionId: string | undefined): boolean {
  if (!sessionId) return false;
  return msMailSessions.delete(sessionId);
}

export function renderMicrosoftOAuthCallbackHtml(
  success: boolean,
  errorMessage?: string,
  sessionInfo?: ExternalMailSessionInfo
): string {
  const payload = success
    ? {
        type: 'OAUTH_AUTH_SUCCESS',
        provider: 'microsoft',
        email: sessionInfo?.email ?? '',
        session: sessionInfo,
      }
    : {
        type: 'OAUTH_AUTH_ERROR',
        provider: 'microsoft',
        error: errorMessage || 'Connexion Microsoft annulée ou refusée.',
      };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Connexion Microsoft réussie. Cette fenêtre va se fermer automatiquement.'
    : 'Connexion Microsoft échouée. Vous pouvez fermer cette fenêtre.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>Connexion Microsoft</title></head>
  <body style="font-family:system-ui,-apple-system,sans-serif;padding:24px;color:#18181b;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}

interface GraphMessageItem {
  id: string;
  conversationId?: string;
  subject?: string;
  receivedDateTime?: string;
  isRead?: boolean;
  hasAttachments?: boolean;
  bodyPreview?: string;
  from?: {
    emailAddress?: {
      name?: string;
      address?: string;
    };
  };
  internetMessageHeaders?: Array<{
    name?: string;
    value?: string;
  }>;
}

async function graphFetchJson<T>(
  accessToken: string,
  url: string,
  extraHeaders: Record<string, string> = {}
): Promise<T> {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
      ...extraHeaders,
    },
    signal: AbortSignal.timeout(12000),
  });
  if (res.status === 401 || res.status === 403) {
    throw new GmailAuthError({
      status: 401,
      reason: 'token_expired',
      providerKind: 'microsoft',
      providerLabel: 'Microsoft Outlook / 365 (OAuth)',
      supportsMicrosoftOAuth: true,
      microsoftOAuthConfigured: isMicrosoftOAuthConfigured(),
      supportsArchiveImport: true,
      message:
        'Session Microsoft expirée ou autorisation Mail.Read manquante. Reconnectez votre compte Microsoft.',
    });
  }
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Erreur Microsoft Graph (${res.status}) ${txt.slice(0, 160)}`);
  }
  return (await res.json()) as T;
}

export async function scanAuthenticatedPlatformsFromMicrosoft(
  session: MicrosoftMailSessionRecord,
  requestedEmail?: string
): Promise<GmailPlatformInventoryResult> {
  const url = `${MS_GRAPH_BASE}/me/messages?$top=180&$orderby=receivedDateTime%20desc&$select=id,from,subject,receivedDateTime,internetMessageHeaders`;
  const data = await graphFetchJson<{
    value?: GraphMessageItem[];
    '@odata.count'?: number;
  }>(session.accessToken, url);

  const items = Array.isArray(data.value) ? data.value : [];
  const platformMap = new Map<
    string,
    GmailPlatformEntry & { bestWeight: number }
  >();

  for (const item of items) {
    const fromEmail = (item.from?.emailAddress?.address || '').trim().toLowerCase();
    const fromName = (item.from?.emailAddress?.name || '').trim();
    const rawFrom = fromEmail
      ? `${fromName ? `"${fromName}" ` : ''}<${fromEmail}>`
      : '';
    const parsedFrom = parseFromHeader(rawFrom);
    if (!parsedFrom.domain) continue;
    if (
      parsedFrom.email &&
      normalizeEmailForCompare(parsedFrom.email) === session.normalizedEmail
    ) {
      continue;
    }

    const headers = Array.isArray(item.internetMessageHeaders)
      ? item.internetMessageHeaders
      : [];
    const hasUnsubscribe = headers.some(
      (h) => (h.name || '').toLowerCase() === 'list-unsubscribe' && Boolean(h.value)
    );
    const subject = item.subject || '';
    const { signal, weight } = classifyPlatformSignal(subject, hasUnsubscribe);
    const ts = item.receivedDateTime
      ? Date.parse(item.receivedDateTime) || Date.now()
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
      if (
        existing.serviceName.toLowerCase() === existing.domain.toLowerCase() &&
        serviceName.toLowerCase() !== rootDomain.toLowerCase()
      ) {
        existing.serviceName = serviceName;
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
    providerKind: 'microsoft',
    providerLabel: 'Microsoft Outlook / 365 (OAuth)',
    scannedMessagesCount: items.length,
    totalMessagesInAccount: items.length,
    platforms,
    generatedAt: Date.now(),
  };
}

export async function inventoryMicrosoftInboxMessages(
  session: MicrosoftMailSessionRecord,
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

  const folderRes = await graphFetchJson<{
    totalItemCount?: number;
    unreadItemCount?: number;
  }>(
    session.accessToken,
    `${MS_GRAPH_BASE}/me/mailFolders/inbox?$select=totalItemCount,unreadItemCount`
  ).catch(() => ({ totalItemCount: undefined, unreadItemCount: undefined }));

  const params = new URLSearchParams({
    $top: String(desiredMax),
    $skip: String(offset),
    $select:
      'id,conversationId,from,subject,receivedDateTime,isRead,hasAttachments,bodyPreview',
  });

  if (extraQuery) {
    if (/^(is:unread|unread|non\s*lus?)$/i.test(extraQuery)) {
      params.set('$filter', 'isRead eq false');
      params.set('$orderby', 'receivedDateTime desc');
    } else {
      const sanitized = extraQuery.replace(/"/g, '').trim();
      params.set('$search', `"${sanitized}"`);
    }
  } else {
    params.set('$orderby', 'receivedDateTime desc');
  }

  const data = await graphFetchJson<{
    value?: GraphMessageItem[];
    '@odata.nextLink'?: string;
  }>(
    session.accessToken,
    `${MS_GRAPH_BASE}/me/mailFolders/inbox/messages?${params.toString()}`,
    extraQuery && !/^(is:unread|unread|non\s*lus?)$/i.test(extraQuery)
      ? { ConsistencyLevel: 'eventual' }
      : {}
  );

  const items = Array.isArray(data.value) ? data.value : [];
  const messages: GmailInboxMessageSummary[] = items.map((item) => {
    const fromEmail = (item.from?.emailAddress?.address || '').trim().toLowerCase();
    const fromName = (item.from?.emailAddress?.name || '').trim();
    const rawFrom = fromEmail
      ? `${fromName ? `"${fromName}" ` : ''}<${fromEmail}>`
      : '';
    const parsedFrom = parseFromHeader(rawFrom);
    const ts = item.receivedDateTime
      ? Date.parse(item.receivedDateTime) || Date.now()
      : Date.now();
    const dateStr = item.receivedDateTime
      ? new Date(item.receivedDateTime).toUTCString()
      : '';
    const cleanPreview = stripHtmlTagsSafely(item.bodyPreview || '')
      .replace(/\s+/g, ' ')
      .trim();

    return {
      id: `ms-${item.id}`,
      threadId: item.conversationId || `ms-conv-${item.id}`,
      fromName: parsedFrom.displayName || parsedFrom.email || 'Expéditeur inconnu',
      fromEmail: parsedFrom.email,
      subject: item.subject || '(Sans objet)',
      snippet: cleanPreview.slice(0, 200),
      bodyPreview: cleanPreview.slice(0, 420) || undefined,
      date: dateStr,
      timestamp: ts,
      unread: item.isRead === false,
      labels: item.isRead === false ? ['UNREAD'] : [],
      categoryLabel:
        item.isRead === false
          ? 'Non lu · Boîte de réception'
          : 'Boîte de réception',
      hasAttachments: Boolean(item.hasAttachments),
      attachmentCount: item.hasAttachments ? 1 : 0,
    };
  });

  const nextPageToken =
    data['@odata.nextLink'] && items.length >= desiredMax
      ? `offset:${offset + items.length}`
      : undefined;

  return {
    verifiedEmail: session.email,
    providerKind: 'microsoft',
    providerLabel: 'Microsoft Outlook / 365 (OAuth)',
    query: extraQuery || undefined,
    totalInboxMessages: folderRes.totalItemCount ?? messages.length,
    unreadInboxMessages: folderRes.unreadItemCount ?? 0,
    scannedCount: messages.length,
    messages,
    nextPageToken,
    generatedAt: Date.now(),
  };
}
