import type {
  GmailInboxInventoryResult,
  GmailInboxMessageSummary,
  GmailPlatformEntry,
  GmailPlatformInventoryResult,
  GmailPlatformSignalType,
} from '../src/types/sora.ts';

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';

export interface GmailProfileInfo {
  emailAddress: string;
  messagesTotal: number;
  threadsTotal: number;
}

export class GmailAuthError extends Error {
  readonly status: number;
  readonly reason: 'not_signed_in' | 'token_expired' | 'account_mismatch';
  readonly requestedEmail?: string;
  readonly connectedEmail?: string;
  readonly providerKind?: 'gmail' | 'imap' | 'microsoft' | 'archive' | 'jmap';
  readonly providerLabel?: string;
  readonly suggestedImapHost?: string;
  readonly suggestedImapPort?: number;
  readonly supportsGoogleOAuth?: boolean;
  readonly supportsMicrosoftOAuth?: boolean;
  readonly microsoftOAuthConfigured?: boolean;
  readonly supportsArchiveImport?: boolean;
  readonly supportsJmapToken?: boolean;
  readonly supportsImap?: boolean;
  readonly appPasswordHint?: string;

  constructor(options: {
    message: string;
    status?: number;
    reason: 'not_signed_in' | 'token_expired' | 'account_mismatch';
    requestedEmail?: string;
    connectedEmail?: string;
    providerKind?: 'gmail' | 'imap' | 'microsoft' | 'archive' | 'jmap';
    providerLabel?: string;
    suggestedImapHost?: string;
    suggestedImapPort?: number;
    supportsGoogleOAuth?: boolean;
    supportsMicrosoftOAuth?: boolean;
    microsoftOAuthConfigured?: boolean;
    supportsArchiveImport?: boolean;
    supportsJmapToken?: boolean;
    supportsImap?: boolean;
    appPasswordHint?: string;
  }) {
    super(options.message);
    this.name = 'GmailAuthError';
    this.status = options.status ?? 401;
    this.reason = options.reason;
    this.requestedEmail = options.requestedEmail;
    this.connectedEmail = options.connectedEmail;
    this.providerKind = options.providerKind;
    this.providerLabel = options.providerLabel;
    this.suggestedImapHost = options.suggestedImapHost;
    this.suggestedImapPort = options.suggestedImapPort;
    this.supportsGoogleOAuth = options.supportsGoogleOAuth;
    this.supportsMicrosoftOAuth = options.supportsMicrosoftOAuth;
    this.microsoftOAuthConfigured = options.microsoftOAuthConfigured;
    this.supportsArchiveImport = options.supportsArchiveImport;
    this.supportsJmapToken = options.supportsJmapToken;
    this.supportsImap = options.supportsImap;
    this.appPasswordHint = options.appPasswordHint;
  }
}

export interface EmailControlIntent {
  emails: string[];
  primaryEmail: string | null;
  wantsPlatformInventory: boolean;
  explicitInboxRequested: boolean;
}

const EMAIL_REGEX = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;

const NEGATIVE_INBOX_REGEX =
  /\b(ne\s+(?:r[eé]cup[eè]re|lis|lire|consulte|liste|montre)\s+pas\s+(?:encore\s+)?(?:(?:les|la|mon|ma|cette)\s+|l['’])?(?:messages?|mails?|e-?mails?|bo[îi]te|inbox)|sans\s+(?:r[eé]cup[eé]rer|lire|consulter)\s+(?:(?:les|la|mon|ma|cette)\s+|l['’])?(?:messages?|mails?|e-?mails?|bo[îi]te|inbox))\b/i;

const EXPLICIT_INBOX_REQUEST_REGEX =
  /(?:r[eé]cup[eè]r(?:e|er|ez)|affiche[rz]?|lis|lire|montre[rz]?|extrai(?:s|t|re|ez)|inventori(?:e|er|ez)|fais\s+l['’]?inventaire\s+de(?:s|\s+tous\s+les)?|liste[rz]?\s+(?:tous\s+)?les|trouve[rz]?\s+les|consulte[rz]?)\s+(?:tous\s+)?(?:les\s+|mes\s+|des\s+)?(?:messages?|e-?mails?|mails?|courriels?)\b|\b(?:bo[îi]te\s+de\s+r[eé]ception|bo[îi]te\s+r[eé]ception|inbox)\b/i;

export function detectEmailControlIntent(
  rawText: string
): EmailControlIntent | null {
  const text = (rawText || '').trim();
  if (!text) return null;

  const matches = text.match(EMAIL_REGEX) ?? [];
  const emails: string[] = [];
  for (const raw of matches) {
    const clean = raw.trim().toLowerCase();
    if (clean && !emails.includes(clean)) {
      emails.push(clean);
    }
  }

  const explicitInboxRequested =
    !NEGATIVE_INBOX_REGEX.test(text) && EXPLICIT_INBOX_REQUEST_REGEX.test(text);

  const asksPlatformsExplicitly =
    /\b(plateformes?|espaces?|comptes?|services?|authentifi[eé]e?s?|inscri(?:t|te|ptions?)|connect[eé]e?s?)\b/i.test(
      text
    );

  if (emails.length === 0 && !explicitInboxRequested) {
    return null;
  }

  // Whenever an email is pasted (alone or with request), allow platform inventory
  // unless user specifically only asked to inspect domain/OSINT DNS without Gmail inventory
  const isPureOsintAsk =
    /\b(dkim|spf|dmarc|rdap|mx|dns|fuite|breach|hibp)\b/i.test(text) &&
    !asksPlatformsExplicitly &&
    !explicitInboxRequested &&
    text.length > 60;

  return {
    emails,
    primaryEmail: emails[0] ?? null,
    wantsPlatformInventory:
      emails.length > 0 ? !isPureOsintAsk : asksPlatformsExplicitly,
    explicitInboxRequested,
  };
}

export function isExplicitInboxRetrievalRequest(rawText: string): boolean {
  const text = (rawText || '').trim();
  if (!text) return false;
  if (NEGATIVE_INBOX_REGEX.test(text)) return false;
  return EXPLICIT_INBOX_REQUEST_REGEX.test(text);
}

export function normalizeEmailForCompare(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/@googlemail\.com$/i, '@gmail.com');
}

async function gmailFetchJson<T>(
  accessToken: string,
  urlPath: string,
  timeoutMs = 10000
): Promise<T> {
  const res = await fetch(`${GMAIL_API_BASE}${urlPath}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (res.status === 401 || res.status === 403) {
    const bodyText = await res.text().catch(() => '');
    const isScope =
      bodyText.toLowerCase().includes('insufficient') ||
      bodyText.toLowerCase().includes('scope');
    throw new GmailAuthError({
      status: 401,
      reason: 'token_expired',
      message: isScope
        ? 'Permissions Gmail insuffisantes. Veuillez reconnecter votre compte Google en lecture seule.'
        : 'Session Google Gmail expirée ou non autorisée. Reconnectez votre compte Google.',
    });
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `Erreur API Gmail (${res.status}) : ${errText.slice(0, 180) || res.statusText}`
    );
  }

  return (await res.json()) as T;
}

export async function verifyGmailAccessProfile(
  accessToken?: string
): Promise<GmailProfileInfo> {
  const token = accessToken?.trim();
  if (!token) {
    throw new GmailAuthError({
      status: 401,
      reason: 'not_signed_in',
      message:
        'Aucune connexion Google active. Connectez-vous avec Google pour autoriser la lecture seule de cette adresse.',
    });
  }

  const profile = await gmailFetchJson<{
    emailAddress?: string;
    messagesTotal?: number;
    threadsTotal?: number;
  }>(token, '/profile');

  const emailAddress = (profile.emailAddress || '').trim().toLowerCase();
  if (!emailAddress) {
    throw new GmailAuthError({
      status: 401,
      reason: 'token_expired',
      message: 'Impossible de vérifier l’adresse du compte Google connecté.',
    });
  }

  return {
    emailAddress,
    messagesTotal: Number(profile.messagesTotal) || 0,
    threadsTotal: Number(profile.threadsTotal) || 0,
  };
}

export async function verifyGmailOwnership(
  accessToken?: string,
  requestedEmail?: string
): Promise<GmailProfileInfo> {
  const cleanRequested = requestedEmail?.trim().toLowerCase();
  if (!accessToken?.trim()) {
    throw new GmailAuthError({
      status: 401,
      reason: 'not_signed_in',
      requestedEmail: cleanRequested,
      message: cleanRequested
        ? `Pour vérifier les plateformes liées à ${cleanRequested}, connectez-vous avec ce compte Google.`
        : 'Connectez votre compte Google (lecture seule Gmail) pour continuer.',
    });
  }

  const profile = await verifyGmailAccessProfile(accessToken);
  if (
    cleanRequested &&
    normalizeEmailForCompare(profile.emailAddress) !==
      normalizeEmailForCompare(cleanRequested)
  ) {
    throw new GmailAuthError({
      status: 401,
      reason: 'account_mismatch',
      requestedEmail: cleanRequested,
      connectedEmail: profile.emailAddress,
      message: `Le compte Google connecté est « ${profile.emailAddress} », ce qui ne correspond pas à « ${cleanRequested} ». Connectez-vous avec « ${cleanRequested} » pour autoriser l’inventaire.`,
    });
  }

  return profile;
}

interface GmailHeader {
  name?: string;
  value?: string;
}

interface GmailMessagePart {
  mimeType?: string;
  filename?: string;
  body?: { data?: string; size?: number };
  parts?: GmailMessagePart[];
}

interface GmailMessageResource {
  id: string;
  threadId?: string;
  labelIds?: string[];
  snippet?: string;
  internalDate?: string;
  payload?: {
    headers?: GmailHeader[];
    mimeType?: string;
    body?: { data?: string; size?: number };
    parts?: GmailMessagePart[];
  };
}

const KNOWN_PLATFORM_NAMES: Record<string, string> = {
  'google.com': 'Google',
  'youtube.com': 'YouTube',
  'github.com': 'GitHub',
  'gitlab.com': 'GitLab',
  'vercel.com': 'Vercel',
  'render.com': 'Render',
  'netlify.com': 'Netlify',
  'heroku.com': 'Heroku',
  'supabase.com': 'Supabase',
  'cloudflare.com': 'Cloudflare',
  'openai.com': 'OpenAI',
  'anthropic.com': 'Anthropic',
  'microsoft.com': 'Microsoft',
  'microsoftonline.com': 'Microsoft Entra / 365',
  'apple.com': 'Apple',
  'icloud.com': 'Apple iCloud',
  'linkedin.com': 'LinkedIn',
  'facebook.com': 'Facebook',
  'facebookmail.com': 'Facebook',
  'meta.com': 'Meta',
  'instagram.com': 'Instagram',
  'tiktok.com': 'TikTok',
  'snapchat.com': 'Snapchat',
  'x.com': 'X (Twitter)',
  'twitter.com': 'X (Twitter)',
  'discord.com': 'Discord',
  'slack.com': 'Slack',
  'notion.so': 'Notion',
  'figma.com': 'Figma',
  'canva.com': 'Canva',
  'stripe.com': 'Stripe',
  'paypal.com': 'PayPal',
  'wave.com': 'Wave',
  'amazon.com': 'Amazon / AWS',
  'aws.amazon.com': 'Amazon Web Services',
  'netflix.com': 'Netflix',
  'spotify.com': 'Spotify',
  'dropbox.com': 'Dropbox',
  'zoom.us': 'Zoom',
  'atlassian.com': 'Atlassian / Jira',
  'trello.com': 'Trello',
  'docker.com': 'Docker',
  'npmjs.com': 'npm',
  'huggingface.co': 'Hugging Face',
  'digitalocean.com': 'DigitalOcean',
  'ovhcloud.com': 'OVHcloud',
  'ovh.com': 'OVHcloud',
};

const MULTI_PART_TLDS = new Set([
  'co.uk',
  'org.uk',
  'ac.uk',
  'com.sn',
  'org.sn',
  'gouv.sn',
  'com.br',
  'com.au',
  'co.jp',
  'co.in',
  'com.fr',
]);

const STRIPPABLE_MAIL_SUBDOMAINS = new Set([
  'mail',
  'email',
  'emails',
  'mailer',
  'noreply',
  'no-reply',
  'notify',
  'notifications',
  'notification',
  'alert',
  'alerts',
  'security',
  'accounts',
  'account',
  'auth',
  'id',
  'sso',
  'login',
  'support',
  'info',
  'news',
  'newsletter',
  'hello',
  'team',
  'updates',
  'update',
  'em',
  'e',
  'm',
  'mg',
  'sg',
  'send',
  'bounce',
  'bounces',
  'mx',
  'smtp',
  'www',
  'app',
]);

export function extractRootDomain(hostname: string): string {
  const clean = hostname.trim().toLowerCase().replace(/^\.+|\.+$/g, '');
  const parts = clean.split('.').filter(Boolean);
  if (parts.length <= 2) return clean;
  const lastTwo = `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
  if (MULTI_PART_TLDS.has(lastTwo) && parts.length >= 3) {
    return `${parts[parts.length - 3]}.${lastTwo}`;
  }
  while (parts.length > 2 && STRIPPABLE_MAIL_SUBDOMAINS.has(parts[0])) {
    parts.shift();
  }
  if (parts.length > 2) {
    return `${parts[parts.length - 2]}.${parts[parts.length - 1]}`;
  }
  return parts.join('.');
}

export function parseFromHeader(rawFrom: string): {
  displayName: string;
  email: string;
  domain: string;
} {
  const trimmed = (rawFrom || '').trim();
  const angleMatch = trimmed.match(/^(.*?)<([^<>@\s]+@[^<>@\s]+)>$/);
  let displayName = '';
  let email = '';

  if (angleMatch) {
    displayName = angleMatch[1].trim().replace(/^["']+|["']+$/g, '');
    email = angleMatch[2].trim().toLowerCase();
  } else {
    const emailMatch = trimmed.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    if (emailMatch) {
      email = emailMatch[0].toLowerCase();
      displayName = trimmed.replace(emailMatch[0], '').trim().replace(/^["']+|["']+$/g, '');
    } else {
      displayName = trimmed;
    }
  }

  const rawDomain = email.includes('@') ? email.split('@')[1] || '' : '';
  const rootDomain = rawDomain ? extractRootDomain(rawDomain) : '';
  return {
    displayName,
    email,
    domain: rootDomain || rawDomain,
  };
}

export function cleanServiceDisplayName(
  displayName: string,
  domain: string
): string {
  if (domain && KNOWN_PLATFORM_NAMES[domain]) {
    return KNOWN_PLATFORM_NAMES[domain];
  }
  const cleaned = displayName
    .replace(/\b(no-?reply|support|team|notifications?|security|accounts?|billing|updates?)\b/gi, '')
    .replace(/[()[\]|–—-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length >= 2 && cleaned.length <= 42 && !cleaned.includes('@')) {
    return cleaned;
  }

  if (domain) {
    const base = domain.split('.')[0] || domain;
    return base.charAt(0).toUpperCase() + base.slice(1);
  }
  return 'Service externe';
}

export function classifyPlatformSignal(
  subject: string,
  hasUnsubscribe: boolean
): { signal: GmailPlatformSignalType; weight: number } {
  const s = (subject || '').toLowerCase();
  if (/\b(oauth|authorized|application|api key|client id|token|integration|app connected|autorisation)\b/i.test(s)) {
    return { signal: 'OAuth / Application', weight: 5 };
  }
  if (/\b(sign[- ]?in|log[- ]?in|connexion|security|s[eé]curit[eé]|2fa|mfa|otp|code de v[eé]rification|verification code|new device|nouvel appareil|password|mot de passe|alerte)\b/i.test(s)) {
    return { signal: 'Connexion / Sécurité', weight: 4 };
  }
  if (/\b(welcome|bienvenue|verify|v[eé]rifi|confirm|activate|activation|registration|inscription|created|cr[eé][eé]|get started|d[eé]marrez)\b/i.test(s)) {
    return { signal: 'Inscription / Vérification', weight: 4 };
  }
  if (/\b(invoice|facture|receipt|re[çc]u|payment|paiement|subscription|abonnement|billing|renewal|renouvellement)\b/i.test(s)) {
    return { signal: 'Facturation / Abonnement', weight: 3 };
  }
  if (hasUnsubscribe) {
    return { signal: 'Service / Espace', weight: 1 };
  }
  return { signal: 'Service / Espace', weight: 2 };
}

function getHeaderValue(headers: GmailHeader[] | undefined, name: string): string {
  if (!Array.isArray(headers)) return '';
  const target = name.toLowerCase();
  const hit = headers.find((h) => h.name?.toLowerCase() === target);
  return hit?.value?.trim() || '';
}

async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  let idx = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await worker(items[current]);
    }
  });
  await Promise.all(workers);
  return results;
}

export async function scanAuthenticatedPlatformsFromGmail(
  accessToken: string | undefined,
  requestedEmail?: string
): Promise<GmailPlatformInventoryResult> {
  const profile = await verifyGmailOwnership(accessToken, requestedEmail);
  const token = accessToken!.trim();

  // Query 1: explicit auth / verification / welcome / security / OAuth / billing signals
  const authQuery =
    '-from:me -in:chats -in:drafts (subject:(welcome OR bienvenue OR verify OR verification OR verifier OR confirm OR confirmation OR otp OR code OR "sign in" OR "log in" OR connexion OR security OR securite OR oauth OR password OR "mot de passe" OR account OR compte OR subscription OR abonnement OR invoice OR facture))';

  // Query 2: broader recent incoming senders to also catch services with other subjects
  const broadQuery = '-from:me -in:chats -in:drafts';

  const [authList, broadList] = await Promise.all([
    gmailFetchJson<{ messages?: Array<{ id: string }> }>(
      token,
      `/messages?q=${encodeURIComponent(authQuery)}&maxResults=120`
    ).catch(() => ({ messages: [] as Array<{ id: string }> })),
    gmailFetchJson<{ messages?: Array<{ id: string }> }>(
      token,
      `/messages?q=${encodeURIComponent(broadQuery)}&maxResults=100`
    ).catch(() => ({ messages: [] as Array<{ id: string }> })),
  ]);

  const idSet = new Set<string>();
  for (const m of authList.messages ?? []) {
    if (m.id) idSet.add(m.id);
  }
  for (const m of broadList.messages ?? []) {
    if (m.id && idSet.size < 180) {
      idSet.add(m.id);
    }
  }

  const messageIds = Array.from(idSet).slice(0, 180);
  const metadataQuery =
    'format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date&metadataHeaders=List-Unsubscribe&metadataHeaders=Return-Path';

  const fetchedMessages = await runWithConcurrency(
    messageIds,
    14,
    async (id) => {
      try {
        return await gmailFetchJson<GmailMessageResource>(
          token,
          `/messages/${encodeURIComponent(id)}?${metadataQuery}`,
          8000
        );
      } catch {
        return null;
      }
    }
  );

  const userDomain = profile.emailAddress.split('@')[1] || '';
  const platformMap = new Map<
    string,
    GmailPlatformEntry & { bestWeight: number }
  >();

  let scannedMessagesCount = 0;
  for (const msg of fetchedMessages) {
    if (!msg) continue;
    scannedMessagesCount += 1;

    const headers = msg.payload?.headers;
    const rawFrom = getHeaderValue(headers, 'From');
    const subject = getHeaderValue(headers, 'Subject');
    const hasUnsubscribe = Boolean(getHeaderValue(headers, 'List-Unsubscribe'));
    const parsedFrom = parseFromHeader(rawFrom);

    if (!parsedFrom.domain) continue;
    if (
      normalizeEmailForCompare(parsedFrom.email) ===
      normalizeEmailForCompare(profile.emailAddress)
    ) {
      continue;
    }

    // Skip generic personal free-webmail senders when there's zero auth/account signal
    const isPersonalWebmail = /^(gmail\.com|yahoo\.(com|fr)|hotmail\.(com|fr)|outlook\.(com|fr)|live\.(com|fr)|proton\.me|protonmail\.com|icloud\.com)$/i.test(
      parsedFrom.domain
    );
    const { signal, weight } = classifyPlatformSignal(subject, hasUnsubscribe);
    if (isPersonalWebmail && weight < 3 && parsedFrom.domain !== userDomain) {
      continue;
    }

    const ts = msg.internalDate ? Number(msg.internalDate) : Date.now();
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

  const platforms: GmailPlatformEntry[] = Array.from(platformMap.values())
    .sort((a, b) => {
      if (b.bestWeight !== a.bestWeight) return b.bestWeight - a.bestWeight;
      if (b.emailCount !== a.emailCount) return b.emailCount - a.emailCount;
      return (b.lastSeenAt || 0) - (a.lastSeenAt || 0);
    })
    .map(({ bestWeight: _ignored, ...rest }) => rest);

  return {
    requestedEmail: (requestedEmail || profile.emailAddress).trim().toLowerCase(),
    verifiedEmail: profile.emailAddress,
    providerKind: 'gmail',
    providerLabel: 'Gmail / Google',
    scannedMessagesCount,
    totalMessagesInAccount: profile.messagesTotal,
    platforms,
    generatedAt: Date.now(),
  };
}

function decodeBase64UrlUtf8(data?: string): string {
  if (!data) return '';
  try {
    const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
    return Buffer.from(normalized, 'base64').toString('utf8');
  } catch {
    return '';
  }
}

export function stripHtmlTagsSafely(rawHtml: string): string {
  return rawHtml
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractPlainTextPreviewAndAttachments(
  payload?: GmailMessageResource['payload']
): { preview: string; attachmentCount: number } {
  if (!payload) return { preview: '', attachmentCount: 0 };

  let plainText = '';
  let htmlFallback = '';
  let attachmentCount = 0;

  const walk = (part: GmailMessagePart) => {
    if (part.filename && part.filename.trim().length > 0) {
      attachmentCount += 1;
    }
    const mime = (part.mimeType || '').toLowerCase();
    if (mime === 'text/plain' && part.body?.data && !plainText) {
      plainText = decodeBase64UrlUtf8(part.body.data).trim();
    } else if (mime === 'text/html' && part.body?.data && !htmlFallback) {
      htmlFallback = decodeBase64UrlUtf8(part.body.data);
    }
    if (Array.isArray(part.parts)) {
      for (const child of part.parts) {
        walk(child);
      }
    }
  };

  walk(payload);

  const chosen = plainText || (htmlFallback ? stripHtmlTagsSafely(htmlFallback) : '');
  const cleanPreview = chosen.replace(/\s+/g, ' ').trim().slice(0, 420);
  return { preview: cleanPreview, attachmentCount };
}

function getInboxCategoryLabel(labelIds: string[]): string {
  if (labelIds.includes('CATEGORY_PRIMARY')) return 'Principal';
  if (labelIds.includes('CATEGORY_UPDATES')) return 'Mises à jour';
  if (labelIds.includes('CATEGORY_SOCIAL')) return 'Réseaux sociaux';
  if (labelIds.includes('CATEGORY_PROMOTIONS')) return 'Promotions';
  if (labelIds.includes('CATEGORY_FORUMS')) return 'Forums';
  return 'Boîte de réception';
}

export async function inventoryGmailInboxMessages(
  accessToken: string | undefined,
  options: {
    requestedEmail?: string;
    query?: string;
    maxResults?: number;
    pageToken?: string;
  } = {}
): Promise<GmailInboxInventoryResult> {
  const profile = await verifyGmailOwnership(accessToken, options.requestedEmail);
  const token = accessToken!.trim();

  const desiredMax = Math.max(
    1,
    Math.min(Number(options.maxResults) || 50, 150)
  );
  const extraQuery = options.query?.trim();
  const effectiveQuery = extraQuery ? `in:inbox (${extraQuery})` : 'in:inbox';

  const [inboxLabel, firstList] = await Promise.all([
    gmailFetchJson<{ messagesTotal?: number; messagesUnread?: number }>(
      token,
      '/labels/INBOX'
    ).catch(() => ({ messagesTotal: undefined, messagesUnread: undefined })),
    gmailFetchJson<{
      messages?: Array<{ id: string }>;
      nextPageToken?: string;
    }>(
      token,
      `/messages?q=${encodeURIComponent(effectiveQuery)}&maxResults=${Math.min(
        desiredMax,
        100
      )}${
        options.pageToken
          ? `&pageToken=${encodeURIComponent(options.pageToken)}`
          : ''
      }`
    ),
  ]);

  const ids: string[] = (firstList.messages ?? []).map((m) => m.id).filter(Boolean);
  let nextPageToken = firstList.nextPageToken;

  if (desiredMax > 100 && nextPageToken && ids.length < desiredMax) {
    const secondList = await gmailFetchJson<{
      messages?: Array<{ id: string }>;
      nextPageToken?: string;
    }>(
      token,
      `/messages?q=${encodeURIComponent(effectiveQuery)}&maxResults=${Math.min(
        desiredMax - ids.length,
        100
      )}&pageToken=${encodeURIComponent(nextPageToken)}`
    ).catch(() => ({ messages: [], nextPageToken: undefined }));
    for (const m of secondList.messages ?? []) {
      if (m.id && !ids.includes(m.id)) {
        ids.push(m.id);
      }
    }
    nextPageToken = secondList.nextPageToken;
  }

  const fetched = await runWithConcurrency(ids.slice(0, desiredMax), 12, async (id) => {
    try {
      return await gmailFetchJson<GmailMessageResource>(
        token,
        `/messages/${encodeURIComponent(id)}?format=full`,
        9000
      );
    } catch {
      return null;
    }
  });

  const messages: GmailInboxMessageSummary[] = [];
  for (const raw of fetched) {
    if (!raw) continue;
    const headers = raw.payload?.headers;
    const rawFrom = getHeaderValue(headers, 'From');
    const parsedFrom = parseFromHeader(rawFrom);
    const subject = getHeaderValue(headers, 'Subject') || '(Sans objet)';
    const date = getHeaderValue(headers, 'Date');
    const labelIds = Array.isArray(raw.labelIds) ? raw.labelIds : [];
    const { preview, attachmentCount } = extractPlainTextPreviewAndAttachments(
      raw.payload
    );

    messages.push({
      id: raw.id,
      threadId: raw.threadId || raw.id,
      fromName: parsedFrom.displayName || parsedFrom.email || 'Expéditeur inconnu',
      fromEmail: parsedFrom.email,
      subject,
      snippet: (raw.snippet || preview || '').trim(),
      bodyPreview: preview || undefined,
      date,
      timestamp: raw.internalDate ? Number(raw.internalDate) : Date.now(),
      unread: labelIds.includes('UNREAD'),
      labels: labelIds,
      categoryLabel: getInboxCategoryLabel(labelIds),
      hasAttachments: attachmentCount > 0,
      attachmentCount,
    });
  }

  return {
    verifiedEmail: profile.emailAddress,
    providerKind: 'gmail',
    providerLabel: 'Gmail / Google',
    query: extraQuery || undefined,
    totalInboxMessages:
      typeof inboxLabel.messagesTotal === 'number'
        ? inboxLabel.messagesTotal
        : messages.length,
    unreadInboxMessages:
      typeof inboxLabel.messagesUnread === 'number'
        ? inboxLabel.messagesUnread
        : messages.filter((m) => m.unread).length,
    scannedCount: messages.length,
    messages,
    nextPageToken,
    generatedAt: Date.now(),
  };
}
