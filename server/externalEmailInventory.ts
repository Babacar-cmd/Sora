import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import type {
  EmailProviderKind,
  ExternalMailSessionInfo,
  GmailInboxInventoryResult,
  GmailInboxMessageSummary,
  GmailPlatformEntry,
  GmailPlatformInventoryResult,
} from '../src/types/sora.ts';
import {
  verifyGmailAccessProfile,
  classifyPlatformSignal,
  cleanServiceDisplayName,
  extractRootDomain,
  GmailAuthError,
  inventoryGmailInboxMessages,
  normalizeEmailForCompare,
  parseFromHeader,
  scanAuthenticatedPlatformsFromGmail,
  stripHtmlTagsSafely,
} from './gmailInventory.ts';
import {
  assertPublicDnsResolution,
  normalizeAndValidateDomain,
} from './osintTools.ts';
import {
  fetchMicrosoftGraphMe,
  getMicrosoftSessionForEmail,
  inventoryMicrosoftInboxMessages,
  isMicrosoftOAuthConfigured,
  saveMicrosoftMailSession,
  scanAuthenticatedPlatformsFromMicrosoft,
} from './microsoftMailOAuth.ts';
import {
  createJmapTokenSession,
  getArchiveSessionForEmail,
  getJmapSessionForEmail,
  inventoryArchiveInbox,
  inventoryJmapInbox,
  scanAuthenticatedPlatformsFromArchive,
  scanAuthenticatedPlatformsFromJmap,
} from './passwordlessMailMethods.ts';

export interface DetectedEmailProviderInfo {
  email: string;
  domain: string;
  providerKind: EmailProviderKind;
  providerLabel: string;
  suggestedImapHost: string;
  suggestedImapPort: number;
  supportsGoogleOAuth: boolean;
  supportsMicrosoftOAuth: boolean;
  microsoftOAuthConfigured: boolean;
  supportsArchiveImport: boolean;
  supportsJmapToken: boolean;
  supportsImap: boolean;
  mxHosts: string[];
  appPasswordHint?: string;
}

interface ImapSessionRecord {
  sessionId: string;
  email: string;
  normalizedEmail: string;
  providerLabel: string;
  imapHost: string;
  imapPort: number;
  password: string;
  connectedAt: number;
  lastUsedAt: number;
  messagesTotal?: number;
  unreadTotal?: number;
}

const IMAP_SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours in memory only
const ALLOWED_IMAP_PORTS = new Set([993, 143]);
const imapSessions = new Map<string, ImapSessionRecord>();

function cleanupExpiredImapSessions(): void {
  const now = Date.now();
  for (const [id, rec] of imapSessions.entries()) {
    if (now - rec.lastUsedAt > IMAP_SESSION_TTL_MS) {
      imapSessions.delete(id);
    }
  }
}

export function extractValidEmail(raw: string): string {
  const clean = (raw || '').trim().toLowerCase();
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(clean) || clean.length > 254) {
    throw new Error('Adresse e-mail invalide.');
  }
  return clean;
}

async function resolveMxWithTimeout(domain: string, timeoutMs = 2600): Promise<string[]> {
  try {
    const records = await Promise.race([
      dns.resolveMx(domain),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('DNS MX timeout')), timeoutMs)
      ),
    ]);
    return [...records]
      .sort((a, b) => a.priority - b.priority)
      .map((r) => r.exchange.trim().toLowerCase().replace(/\.$/, ''))
      .filter(Boolean);
  } catch {
    return [];
  }
}

function buildProviderInfo(
  partial: Omit<
    DetectedEmailProviderInfo,
    | 'supportsMicrosoftOAuth'
    | 'microsoftOAuthConfigured'
    | 'supportsArchiveImport'
    | 'supportsJmapToken'
  > & {
    supportsMicrosoftOAuth?: boolean;
    supportsArchiveImport?: boolean;
    supportsJmapToken?: boolean;
  }
): DetectedEmailProviderInfo {
  return {
    ...partial,
    supportsMicrosoftOAuth: partial.supportsMicrosoftOAuth ?? false,
    microsoftOAuthConfigured: isMicrosoftOAuthConfigured(),
    supportsArchiveImport: partial.supportsArchiveImport ?? true,
    supportsJmapToken: partial.supportsJmapToken ?? false,
  };
}

export async function detectEmailProviderInfo(
  rawEmail: string
): Promise<DetectedEmailProviderInfo> {
  const email = extractValidEmail(rawEmail);
  const domain = email.split('@')[1] || '';
  const mxHosts = await resolveMxWithTimeout(domain);
  const mxJoined = mxHosts.join(' ');

  // 1. Gmail / Google Workspace
  if (
    domain === 'gmail.com' ||
    domain === 'googlemail.com' ||
    /(?:^|\.)(google\.com|googlemail\.com|aspmx\.l\.google\.com|smtp\.google\.com)$/i.test(
      mxJoined
    ) ||
    mxHosts.some(
      (h) => h.endsWith('.google.com') || h.endsWith('.googlemail.com')
    )
  ) {
    return buildProviderInfo({
      email,
      domain,
      providerKind: 'gmail',
      providerLabel: domain === 'gmail.com' || domain === 'googlemail.com' ? 'Gmail' : 'Google Workspace',
      suggestedImapHost: 'imap.gmail.com',
      suggestedImapPort: 993,
      supportsGoogleOAuth: true,
      supportsImap: true,
      mxHosts,
      appPasswordHint:
        'Sans mot de passe : connexion Google en lecture seule, import d’archive Google Takeout (.mbox/.zip) ou empreinte publique OSINT.',
    });
  }

  // 2. Microsoft Outlook / Hotmail / Live / Office 365
  if (
    /^(outlook|hotmail|live|msn)\.(com|fr|be|ca|co\.uk|de|es|it)$/i.test(domain) ||
    mxHosts.some(
      (h) =>
        h.endsWith('.outlook.com') ||
        h.endsWith('.protection.outlook.com') ||
        h.includes('mail.protection.outlook.com')
    )
  ) {
    return buildProviderInfo({
      email,
      domain,
      providerKind: 'microsoft',
      providerLabel: 'Microsoft Outlook / 365',
      suggestedImapHost: 'outlook.office365.com',
      suggestedImapPort: 993,
      supportsGoogleOAuth: false,
      supportsMicrosoftOAuth: true,
      supportsImap: true,
      mxHosts,
      appPasswordHint:
        'Sans mot de passe : connexion Microsoft OAuth (lecture seule Mail.Read), import d’archive (.mbox/.eml/.zip) ou jeton API Graph.',
    });
  }

  // 3. Yahoo Mail
  if (
    /^(yahoo\.(com|fr|co\.uk|ca|de|es|it)|ymail\.com|rocketmail\.com)$/i.test(
      domain
    ) ||
    mxHosts.some((h) => h.endsWith('.yahoodns.net'))
  ) {
    return buildProviderInfo({
      email,
      domain,
      providerKind: 'imap',
      providerLabel: 'Yahoo Mail',
      suggestedImapHost: 'imap.mail.yahoo.com',
      suggestedImapPort: 993,
      supportsGoogleOAuth: false,
      supportsImap: true,
      mxHosts,
      appPasswordHint:
        'Sans mot de passe : importez une archive (.mbox / .eml / .zip) ou lancez l’empreinte publique OSINT. Sinon utilisez un mot de passe d’application Yahoo.',
    });
  }

  // 4. Apple iCloud
  if (
    /^(icloud\.com|me\.com|mac\.com)$/i.test(domain) ||
    mxHosts.some((h) => h.endsWith('.mail.icloud.com'))
  ) {
    return buildProviderInfo({
      email,
      domain,
      providerKind: 'imap',
      providerLabel: 'Apple iCloud Mail',
      suggestedImapHost: 'imap.mail.me.com',
      suggestedImapPort: 993,
      supportsGoogleOAuth: false,
      supportsImap: true,
      mxHosts,
      appPasswordHint:
        'Sans mot de passe : importez un export Apple Mail (.mbox / .eml / .zip) ou utilisez l’empreinte publique OSINT.',
    });
  }

  // 5. Zoho Mail
  if (
    /^(zoho\.com|zohomail\.(com|eu))$/i.test(domain) ||
    mxHosts.some((h) => h.includes('zoho.'))
  ) {
    const isEu = mxHosts.some((h) => h.endsWith('.zoho.eu'));
    return buildProviderInfo({
      email,
      domain,
      providerKind: 'imap',
      providerLabel: 'Zoho Mail',
      suggestedImapHost: isEu ? 'imap.zoho.eu' : 'imap.zoho.com',
      suggestedImapPort: 993,
      supportsGoogleOAuth: false,
      supportsImap: true,
      mxHosts,
      appPasswordHint:
        'Sans mot de passe : importez une archive Zoho (.eml/.mbox/.zip) ou connectez un accès IMAP lecture seule.',
    });
  }

  // 6. OVHcloud
  if (mxHosts.some((h) => h.endsWith('.ovh.net') || h.endsWith('.ovh.com'))) {
    return buildProviderInfo({
      email,
      domain,
      providerKind: 'imap',
      providerLabel: 'OVHcloud Mail',
      suggestedImapHost: 'ssl0.ovh.net',
      suggestedImapPort: 993,
      supportsGoogleOAuth: false,
      supportsJmapToken: true,
      supportsImap: true,
      mxHosts,
    });
  }

  // 7. Gandi
  if (mxHosts.some((h) => h.endsWith('.gandi.net'))) {
    return buildProviderInfo({
      email,
      domain,
      providerKind: 'imap',
      providerLabel: 'Gandi Mail',
      suggestedImapHost: 'mail.gandi.net',
      suggestedImapPort: 993,
      supportsGoogleOAuth: false,
      supportsJmapToken: true,
      supportsImap: true,
      mxHosts,
    });
  }

  // 8. Infomaniak
  if (mxHosts.some((h) => h.includes('infomaniak.'))) {
    return buildProviderInfo({
      email,
      domain,
      providerKind: 'imap',
      providerLabel: 'Infomaniak Mail',
      suggestedImapHost: 'mail.infomaniak.com',
      suggestedImapPort: 993,
      supportsGoogleOAuth: false,
      supportsJmapToken: true,
      supportsImap: true,
      mxHosts,
    });
  }

  // 9. IONOS
  if (
    mxHosts.some(
      (h) =>
        h.includes('ionos.') ||
        h.includes('1and1.') ||
        h.includes('kundenserver.de')
    )
  ) {
    return buildProviderInfo({
      email,
      domain,
      providerKind: 'imap',
      providerLabel: 'IONOS Mail',
      suggestedImapHost: 'imap.ionos.fr',
      suggestedImapPort: 993,
      supportsGoogleOAuth: false,
      supportsImap: true,
      mxHosts,
    });
  }

  // 10. Hostinger
  if (mxHosts.some((h) => h.includes('hostinger.'))) {
    return buildProviderInfo({
      email,
      domain,
      providerKind: 'imap',
      providerLabel: 'Hostinger Mail',
      suggestedImapHost: 'imap.hostinger.com',
      suggestedImapPort: 993,
      supportsGoogleOAuth: false,
      supportsImap: true,
      mxHosts,
    });
  }

  // 11. Fastmail (JMAP natif sans mot de passe principal)
  if (
    /^(fastmail\.(com|fm))$/i.test(domain) ||
    mxHosts.some((h) => h.endsWith('.messagingengine.com'))
  ) {
    return buildProviderInfo({
      email,
      domain,
      providerKind: 'jmap',
      providerLabel: 'Fastmail (JMAP / API)',
      suggestedImapHost: 'imap.fastmail.com',
      suggestedImapPort: 993,
      supportsGoogleOAuth: false,
      supportsJmapToken: true,
      supportsImap: true,
      mxHosts,
      appPasswordHint:
        'Sans mot de passe : collez un jeton API JMAP lecture seule (Mail), ou importez une archive (.mbox / .eml / .zip).',
    });
  }

  // 12. Orange / Free / SFR / La Poste / GMX
  if (/^(orange\.(fr|sn)|wanadoo\.fr|sentoo\.sn)$/i.test(domain)) {
    return buildProviderInfo({
      email,
      domain,
      providerKind: 'imap',
      providerLabel: 'Orange Mail',
      suggestedImapHost: domain.endsWith('.sn') ? 'mail.orange.sn' : 'imap.orange.fr',
      suggestedImapPort: 993,
      supportsGoogleOAuth: false,
      supportsImap: true,
      mxHosts,
    });
  }
  if (domain === 'free.fr') {
    return buildProviderInfo({
      email,
      domain,
      providerKind: 'imap',
      providerLabel: 'Free Mail',
      suggestedImapHost: 'imap.free.fr',
      suggestedImapPort: 993,
      supportsGoogleOAuth: false,
      supportsImap: true,
      mxHosts,
    });
  }
  if (/^(sfr\.fr|neuf\.fr)$/i.test(domain)) {
    return buildProviderInfo({
      email,
      domain,
      providerKind: 'imap',
      providerLabel: 'SFR Mail',
      suggestedImapHost: 'imap.sfr.fr',
      suggestedImapPort: 993,
      supportsGoogleOAuth: false,
      supportsImap: true,
      mxHosts,
    });
  }
  if (domain === 'laposte.net') {
    return buildProviderInfo({
      email,
      domain,
      providerKind: 'imap',
      providerLabel: 'La Poste Mail',
      suggestedImapHost: 'imap.laposte.net',
      suggestedImapPort: 993,
      supportsGoogleOAuth: false,
      supportsImap: true,
      mxHosts,
    });
  }
  if (/^gmx\.(com|fr|de|net)$/i.test(domain)) {
    return buildProviderInfo({
      email,
      domain,
      providerKind: 'imap',
      providerLabel: 'GMX Mail',
      suggestedImapHost: 'imap.gmx.com',
      suggestedImapPort: 993,
      supportsGoogleOAuth: false,
      supportsImap: true,
      mxHosts,
    });
  }

  // 13. Proton Mail
  if (/^(proton\.me|protonmail\.(com|ch)|pm\.me)$/i.test(domain)) {
    return buildProviderInfo({
      email,
      domain,
      providerKind: 'imap',
      providerLabel: 'Proton Mail',
      suggestedImapHost: `imap.${domain}`,
      suggestedImapPort: 993,
      supportsGoogleOAuth: false,
      supportsImap: true,
      mxHosts,
      appPasswordHint:
        'Sans mot de passe : exportez vos messages Proton en .eml/.mbox/.zip et importez-les dans Sora (ou utilisez Proton Bridge en IMAP).',
    });
  }

  // 14. Generic external domain
  const mxFallback =
    mxHosts.find((h) => !h.includes('spam') && !h.includes('relay')) || '';
  const suggestedHost = `imap.${domain}`;
  return buildProviderInfo({
    email,
    domain,
    providerKind: 'imap',
    providerLabel: `Messagerie externe (${domain})`,
    suggestedImapHost: suggestedHost,
    suggestedImapPort: 993,
    supportsGoogleOAuth: false,
    supportsJmapToken: true,
    supportsImap: true,
    mxHosts,
    appPasswordHint: mxFallback
      ? `Serveur MX détecté : ${mxFallback}. Sans mot de passe : importez une archive (.mbox/.eml/.zip), connectez un jeton JMAP, ou vérifiez l’empreinte publique OSINT.`
      : undefined,
  });
}

export async function validateImapHostPublic(rawHost: string): Promise<string> {
  const host = normalizeAndValidateDomain(rawHost);
  const { ipv4, ipv6 } = await assertPublicDnsResolution(host);
  if (ipv4.length === 0 && ipv6.length === 0) {
    throw new Error(`Le serveur IMAP « ${host} » ne résout vers aucune adresse publique.`);
  }
  return host;
}

function buildImapClient(
  host: string,
  port: number,
  email: string,
  password: string
): ImapFlow {
  return new ImapFlow({
    host,
    port,
    secure: port === 993,
    tls: {
      rejectUnauthorized: true,
    },
    auth: {
      user: email,
      pass: password,
    },
    logger: false,
    connectionTimeout: 10000,
    greetingTimeout: 8000,
    socketTimeout: 20000,
  });
}

interface ExtractedImapError {
  message: string;
  responseText: string;
  serverResponseCode: string;
  authenticationFailed: boolean;
}

export function extractImapErrorDetails(err: unknown): ExtractedImapError {
  const obj =
    typeof err === 'object' && err !== null
      ? (err as Record<string, unknown>)
      : {};
  const message =
    err instanceof Error
      ? err.message
      : typeof obj.message === 'string'
      ? obj.message
      : String(err || '');
  const responseText =
    typeof obj.responseText === 'string' ? obj.responseText.trim() : '';
  const serverResponseCode =
    typeof obj.serverResponseCode === 'string'
      ? obj.serverResponseCode.trim().toUpperCase()
      : '';
  const authenticationFailed = Boolean(
    obj.authenticationFailed ||
      serverResponseCode === 'AUTHENTICATIONFAILED' ||
      serverResponseCode === 'AUTHORIZATIONFAILED'
  );
  return {
    message,
    responseText,
    serverResponseCode,
    authenticationFailed,
  };
}

export function buildImapCandidatePasswords(
  rawPassword: string,
  host: string
): string[] {
  const compact = rawPassword.replace(/\s+/g, '');
  const looksLikeSpacedAppPassword =
    /^\s*[a-z0-9]{4}(?:\s+[a-z0-9]{4}){3}\s*$/i.test(rawPassword);
  const isKnownAppPasswordHost =
    host === 'imap.gmail.com' ||
    host === 'imap.mail.yahoo.com' ||
    host === 'imap.mail.me.com' ||
    host === 'outlook.office365.com';

  if (looksLikeSpacedAppPassword && compact && compact !== rawPassword) {
    return [compact, rawPassword];
  }
  if (isKnownAppPasswordHost && compact && compact !== rawPassword) {
    return [rawPassword, compact];
  }
  return [rawPassword];
}

async function probeImapCredentials(
  host: string,
  port: number,
  email: string,
  password: string
): Promise<{ messagesTotal: number; unreadTotal: number }> {
  const client = buildImapClient(host, port, email, password);
  let messagesTotal = 0;
  let unreadTotal = 0;
  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX', { readOnly: true });
    try {
      const mailbox = client.mailbox;
      if (mailbox && typeof mailbox === 'object') {
        messagesTotal = Number(mailbox.exists) || 0;
      }
      const status = await client
        .status('INBOX', { messages: true, unseen: true })
        .catch(() => null);
      if (status) {
        if (typeof status.messages === 'number') messagesTotal = status.messages;
        if (typeof status.unseen === 'number') unreadTotal = status.unseen;
      }
    } finally {
      lock.release();
    }
    return { messagesTotal, unreadTotal };
  } finally {
    await client.logout().catch(() => client.close());
  }
}

export async function createImapSession(input: {
  email: string;
  password: string;
  imapHost?: string;
  imapPort?: number;
}): Promise<ExternalMailSessionInfo> {
  cleanupExpiredImapSessions();
  const email = extractValidEmail(input.email);
  const rawPassword = typeof input.password === 'string' ? input.password : '';
  if (!rawPassword.trim()) {
    throw new Error('Mot de passe ou mot de passe d’application requis.');
  }

  const provider = await detectEmailProviderInfo(email);
  const rawHost = input.imapHost?.trim() || provider.suggestedImapHost;
  const host = await validateImapHostPublic(rawHost);
  const port = Number(input.imapPort) || provider.suggestedImapPort || 993;
  if (!ALLOWED_IMAP_PORTS.has(port)) {
    throw new Error('Seuls les ports IMAP sécurisés 993 (TLS) et 143 (STARTTLS) sont autorisés.');
  }

  const candidates = buildImapCandidatePasswords(rawPassword, host);
  let effectivePassword = candidates[0];
  let messagesTotal = 0;
  let unreadTotal = 0;
  let lastErr: unknown = null;

  for (let i = 0; i < candidates.length; i += 1) {
    const candidate = candidates[i];
    try {
      const probe = await probeImapCredentials(host, port, email, candidate);
      effectivePassword = candidate;
      messagesTotal = probe.messagesTotal;
      unreadTotal = probe.unreadTotal;
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
      const details = extractImapErrorDetails(err);
      // Only retry with the second candidate if it was an auth failure
      if (!details.authenticationFailed && i < candidates.length - 1) {
        break;
      }
    }
  }

  if (lastErr) {
    const details = extractImapErrorDetails(lastErr);
    const combinedLower = `${details.message} ${details.responseText} ${details.serverResponseCode}`.toLowerCase();

    if (
      combinedLower.includes('imap') &&
      (combinedLower.includes('disabled') || combinedLower.includes('not enabled'))
    ) {
      throw new GmailAuthError({
        status: 401,
        reason: 'token_expired',
        requestedEmail: email,
        message: `L’accès IMAP est désactivé sur ${email}. Activez IMAP dans les paramètres de cette boîte mail (sur Gmail : Paramètres → Transfert et POP/IMAP → Activer IMAP), puis réessayez.`,
      });
    }

    if (
      combinedLower.includes('web browser') ||
      combinedLower.includes('application-specific') ||
      combinedLower.includes('app password')
    ) {
      throw new GmailAuthError({
        status: 401,
        reason: 'token_expired',
        requestedEmail: email,
        message: `${host} exige un mot de passe d’application dédié pour ${email} (vérifiez que la validation en deux étapes est active sur ${email} et générez un code à 16 caractères).`,
      });
    }

    if (
      details.authenticationFailed ||
      combinedLower.includes('auth') ||
      combinedLower.includes('login') ||
      combinedLower.includes('credentials') ||
      combinedLower.includes('invalid')
    ) {
      const serverDetail = details.responseText ? ` (${details.responseText})` : '';
      const gmailHint =
        host === 'imap.gmail.com'
          ? ` Vérifiez bien que le mot de passe d’application de 16 caractères a été créé depuis le compte ${email} lui-même (et non un autre compte Google connecté dans votre navigateur), et que la validation en deux étapes est activée sur ${email}.`
          : ' Vérifiez le mot de passe ou utilisez un mot de passe d’application.';
      throw new GmailAuthError({
        status: 401,
        reason: 'token_expired',
        requestedEmail: email,
        message: `Identifiants refusés par ${host} pour ${email}${serverDetail}.${gmailHint}`,
      });
    }

    const displayDetail =
      details.responseText ||
      (details.message && details.message !== 'Command failed'
        ? details.message
        : details.serverResponseCode || 'Erreur réseau ou serveur IMAP');
    throw new Error(`Connexion IMAP impossible sur ${host}:${port} — ${displayDetail}`);
  }

  const sessionId = crypto.randomBytes(24).toString('hex');
  const now = Date.now();
  const record: ImapSessionRecord = {
    sessionId,
    email,
    normalizedEmail: normalizeEmailForCompare(email),
    providerLabel: provider.providerLabel,
    imapHost: host,
    imapPort: port,
    password: effectivePassword,
    connectedAt: now,
    lastUsedAt: now,
    messagesTotal,
    unreadTotal,
  };

  // Replace any older session for the same email to keep RAM clean
  for (const [existingId, existingRec] of imapSessions.entries()) {
    if (existingRec.normalizedEmail === record.normalizedEmail) {
      imapSessions.delete(existingId);
    }
  }
  imapSessions.set(sessionId, record);

  return {
    sessionId,
    email: record.email,
    providerLabel: record.providerLabel,
    imapHost: record.imapHost,
    imapPort: record.imapPort,
    connectedAt: record.connectedAt,
    messagesTotal,
    unreadTotal,
  };
}

export function getImapSessionForEmail(
  email: string,
  sessionMap?: Record<string, string>
): ImapSessionRecord | null {
  cleanupExpiredImapSessions();
  if (!sessionMap) return null;
  const targetNorm = normalizeEmailForCompare(email);

  for (const [mapEmail, sid] of Object.entries(sessionMap)) {
    if (normalizeEmailForCompare(mapEmail) !== targetNorm) continue;
    const rec = imapSessions.get(sid);
    if (rec && rec.normalizedEmail === targetNorm) {
      rec.lastUsedAt = Date.now();
      return rec;
    }
  }
  return null;
}

export function getAnyImapSessionFromMap(
  sessionMap?: Record<string, string>
): ImapSessionRecord | null {
  cleanupExpiredImapSessions();
  if (!sessionMap) return null;
  for (const sid of Object.values(sessionMap)) {
    const rec = imapSessions.get(sid);
    if (rec) {
      rec.lastUsedAt = Date.now();
      return rec;
    }
  }
  return null;
}

export function deleteImapSession(sessionId: string): boolean {
  return imapSessions.delete(sessionId);
}

export async function scanAuthenticatedPlatformsFromImap(
  session: ImapSessionRecord,
  requestedEmail?: string
): Promise<GmailPlatformInventoryResult> {
  const client = buildImapClient(
    session.imapHost,
    session.imapPort,
    session.email,
    session.password
  );

  const platformMap = new Map<
    string,
    GmailPlatformEntry & { bestWeight: number }
  >();
  let scannedMessagesCount = 0;
  let totalMessagesInAccount = session.messagesTotal || 0;
  const userDomain = session.email.split('@')[1] || '';

  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX', { readOnly: true });
    try {
      const exists =
        client.mailbox && typeof client.mailbox === 'object'
          ? Number(client.mailbox.exists) || 0
          : 0;
      totalMessagesInAccount = exists;

      if (exists > 0) {
        const startSeq = Math.max(1, exists - 219);
        const range = `${startSeq}:${exists}`;

        for await (const msg of client.fetch(range, {
          envelope: true,
          internalDate: true,
          headers: ['from', 'subject', 'date', 'list-unsubscribe', 'return-path'],
        })) {
          scannedMessagesCount += 1;

          let parsedHeaders: Awaited<ReturnType<typeof simpleParser>> | null = null;
          if (msg.headers && Buffer.isBuffer(msg.headers)) {
            parsedHeaders = await simpleParser(
              Buffer.concat([msg.headers, Buffer.from('\r\n\r\n')])
            ).catch(() => null);
          }

          const envFrom = msg.envelope?.from?.[0];
          const fallbackFrom = envFrom
            ? `${envFrom.name ? `"${envFrom.name}" ` : ''}<${envFrom.address || ''}>`
            : '';
          const rawFrom =
            parsedHeaders?.from?.text ||
            (typeof parsedHeaders?.headers.get('from') === 'string'
              ? (parsedHeaders.headers.get('from') as string)
              : fallbackFrom);

          const subject =
            parsedHeaders?.subject || msg.envelope?.subject || '';
          const hasUnsubscribe = Boolean(
            parsedHeaders?.headers.get('list-unsubscribe')
          );
          const parsedFrom = parseFromHeader(rawFrom);

          if (!parsedFrom.domain) continue;
          if (
            parsedFrom.email &&
            normalizeEmailForCompare(parsedFrom.email) === session.normalizedEmail
          ) {
            continue;
          }

          const isPersonalWebmail =
            /^(gmail\.com|yahoo\.(com|fr)|hotmail\.(com|fr)|outlook\.(com|fr)|live\.(com|fr)|proton\.me|protonmail\.com|icloud\.com)$/i.test(
              parsedFrom.domain
            );
          const { signal, weight } = classifyPlatformSignal(subject, hasUnsubscribe);
          if (isPersonalWebmail && weight < 3 && parsedFrom.domain !== userDomain) {
            continue;
          }

          const ts =
            msg.internalDate instanceof Date
              ? msg.internalDate.getTime()
              : parsedHeaders?.date instanceof Date
              ? parsedHeaders.date.getTime()
              : Date.now();

          const serviceName = cleanServiceDisplayName(
            parsedFrom.displayName,
            parsedFrom.domain
          );
          const existing = platformMap.get(parsedFrom.domain);

          if (!existing) {
            platformMap.set(parsedFrom.domain, {
              serviceName,
              domain: parsedFrom.domain,
              signalType: signal,
              emailCount: 1,
              firstSeenAt: ts,
              lastSeenAt: ts,
              sampleSubject: subject ? subject.slice(0, 120) : undefined,
              bestWeight: weight,
            });
          } else {
            existing.emailCount += 1;
            if (!existing.firstSeenAt || ts < existing.firstSeenAt) {
              existing.firstSeenAt = ts;
            }
            if (!existing.lastSeenAt || ts > existing.lastSeenAt) {
              existing.lastSeenAt = ts;
            }
            if (weight > existing.bestWeight) {
              existing.bestWeight = weight;
              existing.signalType = signal;
              if (subject) {
                existing.sampleSubject = subject.slice(0, 120);
              }
            }
          }
        }
      }
    } finally {
      lock.release();
    }
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    if (
      rawMsg.toLowerCase().includes('auth') ||
      rawMsg.toLowerCase().includes('login')
    ) {
      throw new GmailAuthError({
        status: 401,
        reason: 'token_expired',
        requestedEmail: session.email,
        message: `Session IMAP expirée ou refusée pour ${session.email}. Veuillez reconnecter ce compte.`,
      });
    }
    throw new Error(`Erreur lors de l’analyse IMAP : ${rawMsg}`);
  } finally {
    await client.logout().catch(() => client.close());
  }

  const platforms: GmailPlatformEntry[] = Array.from(platformMap.values())
    .sort((a, b) => {
      if (b.bestWeight !== a.bestWeight) return b.bestWeight - a.bestWeight;
      if (b.emailCount !== a.emailCount) return b.emailCount - a.emailCount;
      return (b.lastSeenAt || 0) - (a.lastSeenAt || 0);
    })
    .map(({ bestWeight: _ignored, ...rest }) => rest);

  return {
    requestedEmail: (requestedEmail || session.email).trim().toLowerCase(),
    verifiedEmail: session.email,
    providerKind: 'imap',
    providerLabel: session.providerLabel,
    scannedMessagesCount,
    totalMessagesInAccount,
    platforms,
    generatedAt: Date.now(),
  };
}

export async function inventoryExternalImapInbox(
  session: ImapSessionRecord,
  options: {
    query?: string;
    maxResults?: number;
    pageToken?: string;
  } = {}
): Promise<GmailInboxInventoryResult> {
  const client = buildImapClient(
    session.imapHost,
    session.imapPort,
    session.email,
    session.password
  );

  const desiredMax = Math.max(1, Math.min(Number(options.maxResults) || 50, 100));
  const extraQuery = options.query?.trim() || '';
  const offset = options.pageToken?.startsWith('offset:')
    ? Math.max(0, Number(options.pageToken.slice(7)) || 0)
    : 0;

  let totalInboxMessages = 0;
  let unreadInboxMessages = 0;
  const messages: GmailInboxMessageSummary[] = [];
  let nextPageToken: string | undefined;

  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX', { readOnly: true });
    try {
      const mailbox = client.mailbox;
      if (mailbox && typeof mailbox === 'object') {
        totalInboxMessages = Number(mailbox.exists) || 0;
      }
      const status = await client
        .status('INBOX', { messages: true, unseen: true })
        .catch(() => null);
      if (status) {
        if (typeof status.messages === 'number') {
          totalInboxMessages = status.messages;
        }
        if (typeof status.unseen === 'number') {
          unreadInboxMessages = status.unseen;
        }
      }

      if (totalInboxMessages > 0) {
        let matchingUids: number[] = [];
        if (extraQuery) {
          if (/^is:unread$/i.test(extraQuery)) {
            matchingUids =
              (await client
                .search({ seen: false }, { uid: true })
                .catch(() => [])) || [];
          } else {
            const cleanTerm = extraQuery.replace(/^from:/i, '').trim();
            const isFromOnly = /^from:/i.test(extraQuery);
            const searchObj = isFromOnly
              ? { from: cleanTerm }
              : {
                  or: [
                    { from: cleanTerm },
                    { subject: cleanTerm },
                    { text: cleanTerm },
                  ],
                };
            const found = await client
              .search(searchObj, { uid: true })
              .catch(() => null);
            matchingUids = Array.isArray(found)
              ? found
              : (await client.search({ all: true }, { uid: true }).catch(() => [])) || [];
          }
        } else {
          matchingUids =
            (await client.search({ all: true }, { uid: true }).catch(() => [])) ||
            [];
        }

        const sortedDesc = [...matchingUids].sort((a, b) => b - a);
        const pageUids = sortedDesc.slice(offset, offset + desiredMax);
        if (offset + desiredMax < sortedDesc.length) {
          nextPageToken = `offset:${offset + desiredMax}`;
        }

        if (pageUids.length > 0) {
          const collected: GmailInboxMessageSummary[] = [];
          for await (const msg of client.fetch(
            pageUids,
            {
              uid: true,
              flags: true,
              internalDate: true,
              envelope: true,
              source: true,
            },
            { uid: true }
          )) {
            let parsed: Awaited<ReturnType<typeof simpleParser>> | null = null;
            if (msg.source && Buffer.isBuffer(msg.source)) {
              parsed = await simpleParser(msg.source).catch(() => null);
            }

            const envFrom = msg.envelope?.from?.[0];
            const fallbackFrom = envFrom
              ? `${envFrom.name ? `"${envFrom.name}" ` : ''}<${envFrom.address || ''}>`
              : '';
            const rawFrom = parsed?.from?.text || fallbackFrom;
            const parsedFrom = parseFromHeader(rawFrom);

            const subject =
              parsed?.subject || msg.envelope?.subject || '(Sans objet)';
            const ts =
              msg.internalDate instanceof Date
                ? msg.internalDate.getTime()
                : parsed?.date instanceof Date
                ? parsed.date.getTime()
                : Date.now();
            const dateStr =
              parsed?.date instanceof Date
                ? parsed.date.toUTCString()
                : msg.envelope?.date
                ? new Date(msg.envelope.date).toUTCString()
                : '';

            const plainText = (parsed?.text || '').trim();
            const htmlAsText =
              typeof parsed?.html === 'string'
                ? stripHtmlTagsSafely(parsed.html)
                : '';
            const cleanBody = (plainText || htmlAsText)
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 420);

            const flagsArr = msg.flags ? Array.from(msg.flags) : [];
            const unread = !msg.flags?.has('\\Seen');
            const attachmentCount = Array.isArray(parsed?.attachments)
              ? parsed.attachments.length
              : 0;

            collected.push({
              id: `imap-${msg.uid}`,
              threadId: `imap-thread-${msg.uid}`,
              fromName:
                parsedFrom.displayName ||
                parsedFrom.email ||
                'Expéditeur inconnu',
              fromEmail: parsedFrom.email,
              subject,
              snippet: cleanBody.slice(0, 200),
              bodyPreview: cleanBody || undefined,
              date: dateStr,
              timestamp: ts,
              unread,
              labels: flagsArr,
              categoryLabel: unread ? 'Non lu · Boîte de réception' : 'Boîte de réception',
              hasAttachments: attachmentCount > 0,
              attachmentCount,
            });
          }

          collected.sort((a, b) => b.timestamp - a.timestamp);
          messages.push(...collected);
        }
      }
    } finally {
      lock.release();
    }
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    if (
      rawMsg.toLowerCase().includes('auth') ||
      rawMsg.toLowerCase().includes('login')
    ) {
      throw new GmailAuthError({
        status: 401,
        reason: 'token_expired',
        requestedEmail: session.email,
        message: `Session IMAP expirée ou refusée pour ${session.email}. Veuillez reconnecter ce compte.`,
      });
    }
    throw new Error(`Erreur lors de la lecture IMAP : ${rawMsg}`);
  } finally {
    await client.logout().catch(() => client.close());
  }

  return {
    verifiedEmail: session.email,
    providerKind: 'imap',
    providerLabel: session.providerLabel,
    query: extraQuery || undefined,
    totalInboxMessages: totalInboxMessages || messages.length,
    unreadInboxMessages,
    scannedCount: messages.length,
    messages,
    nextPageToken,
    generatedAt: Date.now(),
  };
}

export interface EmailAuthBundle {
  gmailAccessToken?: string;
  gmailTokensMap?: Record<string, string>;
  imapSessionsMap?: Record<string, string>;
  microsoftSessionsMap?: Record<string, string>;
  microsoftCookieSid?: string;
  archiveSessionsMap?: Record<string, string>;
  jmapSessionsMap?: Record<string, string>;
}

export async function connectReadOnlyTokenSession(input: {
  tokenType: 'jmap' | 'microsoft' | 'gmail';
  token: string;
  email?: string;
  jmapBaseUrl?: string;
}): Promise<{
  tokenType: 'jmap' | 'microsoft' | 'gmail';
  session?: ExternalMailSessionInfo;
  gmailEmail?: string;
  gmailAccessToken?: string;
}> {
  const cleanToken = (input.token || '').trim().replace(/^Bearer\s+/i, '');
  if (!cleanToken) {
    throw new Error('Jeton API lecture seule requis.');
  }

  if (input.tokenType === 'jmap') {
    const email = extractValidEmail(input.email || '');
    const session = await createJmapTokenSession({
      email,
      token: cleanToken,
      jmapBaseUrl: input.jmapBaseUrl,
    });
    return { tokenType: 'jmap', session };
  }

  if (input.tokenType === 'microsoft') {
    const profile = await fetchMicrosoftGraphMe(cleanToken);
    if (
      input.email &&
      input.email.trim() &&
      normalizeEmailForCompare(input.email) !==
        normalizeEmailForCompare(profile.email)
    ) {
      throw new GmailAuthError({
        status: 401,
        reason: 'account_mismatch',
        requestedEmail: input.email.trim().toLowerCase(),
        connectedEmail: profile.email,
        providerKind: 'microsoft',
        message: `Ce jeton Microsoft appartient à ${profile.email}, pas à ${input.email.trim().toLowerCase()}.`,
      });
    }
    const session = saveMicrosoftMailSession(
      cleanToken,
      profile.email,
      profile.displayName
    );
    return { tokenType: 'microsoft', session };
  }

  // Gmail API read-only Bearer token verified live against /users/me/profile
  const profile = await verifyGmailAccessProfile(cleanToken);
  if (
    input.email &&
    input.email.trim() &&
    normalizeEmailForCompare(input.email) !==
      normalizeEmailForCompare(profile.emailAddress)
  ) {
    throw new GmailAuthError({
      status: 401,
      reason: 'account_mismatch',
      requestedEmail: input.email.trim().toLowerCase(),
      connectedEmail: profile.emailAddress,
      providerKind: 'gmail',
      message: `Ce jeton Gmail appartient à ${profile.emailAddress}, pas à ${input.email.trim().toLowerCase()}.`,
    });
  }
  return {
    tokenType: 'gmail',
    gmailEmail: profile.emailAddress,
    gmailAccessToken: cleanToken,
  };
}

export function parseSessionHeaderJson(raw: unknown): Record<string, string> {
  if (typeof raw !== 'string' || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof k === 'string' && typeof v === 'string' && k.trim() && v.trim()) {
        out[normalizeEmailForCompare(k)] = v.trim();
      }
    }
    return out;
  } catch {
    return {};
  }
}

function pickGmailTokenForEmail(
  email: string | undefined,
  auth: EmailAuthBundle
): string | undefined {
  if (email && auth.gmailTokensMap) {
    const norm = normalizeEmailForCompare(email);
    const exact = auth.gmailTokensMap[norm];
    if (exact && exact.trim()) return exact.trim();
  }
  if (auth.gmailAccessToken && auth.gmailAccessToken.trim()) {
    return auth.gmailAccessToken.trim();
  }
  if (auth.gmailTokensMap) {
    const first = Object.values(auth.gmailTokensMap)[0];
    if (first && first.trim()) return first.trim();
  }
  return undefined;
}

function buildProviderAwareAuthError(
  baseErr: GmailAuthError,
  provider: DetectedEmailProviderInfo
): GmailAuthError {
  const isNonGoogle = provider.providerKind !== 'gmail';
  let message = baseErr.message;
  if (isNonGoogle && baseErr.reason !== 'token_expired') {
    if (provider.providerKind === 'microsoft') {
      message = `Pour inventorier ${provider.email} (${provider.providerLabel}), autorisez la connexion sans mot de passe via Microsoft OAuth ou importez une archive e-mail.`;
    } else if (provider.providerKind === 'jmap') {
      message = `Pour inventorier ${provider.email} (${provider.providerLabel}), connectez un jeton JMAP lecture seule ou importez une archive e-mail.`;
    } else {
      message = `Pour inventorier ${provider.email} (${provider.providerLabel}), importez une archive (.mbox / .eml / .zip) sans mot de passe ou connectez la boîte en lecture seule.`;
    }
  }
  return new GmailAuthError({
    status: baseErr.status,
    reason:
      isNonGoogle && baseErr.reason === 'account_mismatch'
        ? 'not_signed_in'
        : baseErr.reason,
    requestedEmail: baseErr.requestedEmail || provider.email,
    connectedEmail: isNonGoogle ? undefined : baseErr.connectedEmail,
    providerKind: provider.providerKind,
    providerLabel: provider.providerLabel,
    suggestedImapHost: provider.suggestedImapHost,
    suggestedImapPort: provider.suggestedImapPort,
    supportsGoogleOAuth: provider.supportsGoogleOAuth,
    supportsMicrosoftOAuth: provider.supportsMicrosoftOAuth,
    microsoftOAuthConfigured: provider.microsoftOAuthConfigured,
    supportsArchiveImport: provider.supportsArchiveImport,
    supportsJmapToken: provider.supportsJmapToken,
    supportsImap: provider.supportsImap,
    appPasswordHint: provider.appPasswordHint,
    message,
  });
}

export async function inventoryPlatformsUnified(
  auth: EmailAuthBundle,
  requestedEmail?: string
): Promise<GmailPlatformInventoryResult> {
  const cleanEmail = requestedEmail?.trim().toLowerCase();

  // 1. Direct match on any active passwordless or IMAP session for the requested email
  if (cleanEmail) {
    const archiveRec = getArchiveSessionForEmail(cleanEmail, auth.archiveSessionsMap);
    if (archiveRec) {
      return scanAuthenticatedPlatformsFromArchive(archiveRec, cleanEmail);
    }

    const msRec = getMicrosoftSessionForEmail(
      cleanEmail,
      auth.microsoftSessionsMap,
      auth.microsoftCookieSid
    );
    if (msRec) {
      return scanAuthenticatedPlatformsFromMicrosoft(msRec, cleanEmail);
    }

    const jmapRec = getJmapSessionForEmail(cleanEmail, auth.jmapSessionsMap);
    if (jmapRec) {
      return scanAuthenticatedPlatformsFromJmap(jmapRec, cleanEmail);
    }

    const imapRec = getImapSessionForEmail(cleanEmail, auth.imapSessionsMap);
    if (imapRec) {
      return scanAuthenticatedPlatformsFromImap(imapRec, cleanEmail);
    }
  } else {
    const anyArchive = getArchiveSessionForEmail(undefined, auth.archiveSessionsMap);
    if (anyArchive) {
      return scanAuthenticatedPlatformsFromArchive(anyArchive);
    }

    const anyMs = getMicrosoftSessionForEmail(
      undefined,
      auth.microsoftSessionsMap,
      auth.microsoftCookieSid
    );
    if (anyMs) {
      return scanAuthenticatedPlatformsFromMicrosoft(anyMs);
    }

    const anyJmap = getJmapSessionForEmail(undefined, auth.jmapSessionsMap);
    if (anyJmap) {
      return scanAuthenticatedPlatformsFromJmap(anyJmap);
    }

    const anyImap = getAnyImapSessionFromMap(auth.imapSessionsMap);
    const fallbackGmailToken = pickGmailTokenForEmail(undefined, auth);
    if (anyImap && !fallbackGmailToken) {
      return scanAuthenticatedPlatformsFromImap(anyImap);
    }
  }

  // 2. If email was specified, detect its real provider via DNS MX first
  let providerInfo: DetectedEmailProviderInfo | null = null;
  if (cleanEmail) {
    providerInfo = await detectEmailProviderInfo(cleanEmail);
  }

  const matchedGmailToken = pickGmailTokenForEmail(cleanEmail, auth);

  // If it's clearly a non-Google provider and no passwordless or IMAP session exists yet
  if (providerInfo && providerInfo.providerKind !== 'gmail') {
    throw new GmailAuthError({
      status: 401,
      reason: 'not_signed_in',
      requestedEmail: providerInfo.email,
      providerKind: providerInfo.providerKind,
      providerLabel: providerInfo.providerLabel,
      suggestedImapHost: providerInfo.suggestedImapHost,
      suggestedImapPort: providerInfo.suggestedImapPort,
      supportsGoogleOAuth: false,
      supportsMicrosoftOAuth: providerInfo.supportsMicrosoftOAuth,
      microsoftOAuthConfigured: providerInfo.microsoftOAuthConfigured,
      supportsArchiveImport: providerInfo.supportsArchiveImport,
      supportsJmapToken: providerInfo.supportsJmapToken,
      supportsImap: providerInfo.supportsImap,
      appPasswordHint: providerInfo.appPasswordHint,
      message:
        providerInfo.providerKind === 'microsoft'
          ? `Pour inventorier les plateformes liées à ${providerInfo.email} (${providerInfo.providerLabel}) sans mot de passe, connectez-vous via Microsoft OAuth ou importez une archive e-mail.`
          : `Pour inventorier les plateformes liées à ${providerInfo.email} (${providerInfo.providerLabel}) sans mot de passe, importez une archive (.mbox / .eml / .zip), utilisez un jeton API, ou connectez la boîte en lecture seule.`,
    });
  }

  try {
    return await scanAuthenticatedPlatformsFromGmail(matchedGmailToken, cleanEmail);
  } catch (err) {
    if (err instanceof GmailAuthError && providerInfo) {
      throw buildProviderAwareAuthError(err, providerInfo);
    }
    throw err;
  }
}

export async function inventoryInboxUnified(
  auth: EmailAuthBundle,
  options: {
    requestedEmail?: string;
    query?: string;
    maxResults?: number;
    pageToken?: string;
  } = {}
): Promise<GmailInboxInventoryResult> {
  const cleanEmail = options.requestedEmail?.trim().toLowerCase();
  const pageOpts = {
    query: options.query,
    maxResults: options.maxResults,
    pageToken: options.pageToken,
  };

  // 1. Direct match on active passwordless or IMAP session
  if (cleanEmail) {
    const archiveRec = getArchiveSessionForEmail(cleanEmail, auth.archiveSessionsMap);
    if (archiveRec) {
      return inventoryArchiveInbox(archiveRec, pageOpts);
    }

    const msRec = getMicrosoftSessionForEmail(
      cleanEmail,
      auth.microsoftSessionsMap,
      auth.microsoftCookieSid
    );
    if (msRec) {
      return inventoryMicrosoftInboxMessages(msRec, pageOpts);
    }

    const jmapRec = getJmapSessionForEmail(cleanEmail, auth.jmapSessionsMap);
    if (jmapRec) {
      return inventoryJmapInbox(jmapRec, pageOpts);
    }

    const imapRec = getImapSessionForEmail(cleanEmail, auth.imapSessionsMap);
    if (imapRec) {
      return inventoryExternalImapInbox(imapRec, pageOpts);
    }
  } else {
    const anyArchive = getArchiveSessionForEmail(undefined, auth.archiveSessionsMap);
    if (anyArchive) {
      return inventoryArchiveInbox(anyArchive, pageOpts);
    }

    const anyMs = getMicrosoftSessionForEmail(
      undefined,
      auth.microsoftSessionsMap,
      auth.microsoftCookieSid
    );
    if (anyMs) {
      return inventoryMicrosoftInboxMessages(anyMs, pageOpts);
    }

    const anyJmap = getJmapSessionForEmail(undefined, auth.jmapSessionsMap);
    if (anyJmap) {
      return inventoryJmapInbox(anyJmap, pageOpts);
    }

    const anyImap = getAnyImapSessionFromMap(auth.imapSessionsMap);
    const fallbackGmailToken = pickGmailTokenForEmail(undefined, auth);
    if (anyImap && !fallbackGmailToken) {
      return inventoryExternalImapInbox(anyImap, pageOpts);
    }
  }

  let providerInfo: DetectedEmailProviderInfo | null = null;
  if (cleanEmail) {
    providerInfo = await detectEmailProviderInfo(cleanEmail);
  }

  if (providerInfo && providerInfo.providerKind !== 'gmail') {
    throw new GmailAuthError({
      status: 401,
      reason: 'not_signed_in',
      requestedEmail: providerInfo.email,
      providerKind: providerInfo.providerKind,
      providerLabel: providerInfo.providerLabel,
      suggestedImapHost: providerInfo.suggestedImapHost,
      suggestedImapPort: providerInfo.suggestedImapPort,
      supportsGoogleOAuth: false,
      supportsMicrosoftOAuth: providerInfo.supportsMicrosoftOAuth,
      microsoftOAuthConfigured: providerInfo.microsoftOAuthConfigured,
      supportsArchiveImport: providerInfo.supportsArchiveImport,
      supportsJmapToken: providerInfo.supportsJmapToken,
      supportsImap: providerInfo.supportsImap,
      appPasswordHint: providerInfo.appPasswordHint,
      message: `Pour récupérer les messages de la boîte de réception de ${providerInfo.email} (${providerInfo.providerLabel}), connectez d’abord cette adresse via une méthode autorisée (OAuth, archive importée, jeton API ou IMAP).`,
    });
  }

  const matchedGmailToken = pickGmailTokenForEmail(cleanEmail, auth);
  try {
    return await inventoryGmailInboxMessages(matchedGmailToken, options);
  } catch (err) {
    if (err instanceof GmailAuthError && providerInfo) {
      throw buildProviderAwareAuthError(err, providerInfo);
    }
    throw err;
  }
}

export { extractRootDomain };
