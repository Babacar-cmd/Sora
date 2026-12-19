import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import JSZip from 'jszip';
import type {
  CodeProject,
  LinkCloneResult,
  LinkInventoryItem,
  LinkInventoryResult,
  LinkResourceCategory,
  LinkSourceKind,
  PrivateLinkAuthMode,
} from '../src/types/sora.ts';
import { cloneProjectFromPath } from './projectCloner.ts';
import { createUploadShare } from './shareStore.ts';

export interface PrivateLinkAuthInput {
  mode?: PrivateLinkAuthMode;
  token?: string;
  username?: string;
  password?: string;
  cookie?: string;
  headerName?: string;
  headerValue?: string;
}

const FORBIDDEN_CUSTOM_HEADERS = new Set([
  'host',
  'content-length',
  'transfer-encoding',
  'connection',
  'keep-alive',
  'upgrade',
  'te',
  'expect',
  'proxy-authorization',
  'origin',
  'referer',
]);

function hasControlChars(val: string): boolean {
  return /[\r\n\0]/.test(val);
}

function buildAuthorizedHeaders(
  auth?: PrivateLinkAuthInput,
  githubToken?: string
): {
  mode: PrivateLinkAuthMode;
  headers: Record<string, string>;
  effectiveGithubToken?: string;
} {
  const rawMode = auth?.mode ?? 'none';
  if (rawMode === 'bearer_token') {
    const token = (auth?.token ?? '').trim();
    if (!token || hasControlChars(token) || token.length > 4096) {
      throw new LinkInventoryError(
        'invalid_url',
        'Jeton d’accès Bearer invalide ou manquant pour ce lien privé.'
      );
    }
    return {
      mode: 'bearer_token',
      headers: { Authorization: `Bearer ${token}` },
      effectiveGithubToken: token,
    };
  }
  if (rawMode === 'basic_auth') {
    const username = (auth?.username ?? '').trim();
    const password = auth?.password ?? '';
    if (
      (!username && !password) ||
      hasControlChars(username) ||
      hasControlChars(password) ||
      username.length > 512 ||
      password.length > 2048
    ) {
      throw new LinkInventoryError(
        'invalid_url',
        'Identifiants Basic Auth invalides ou incomplets.'
      );
    }
    const encoded = Buffer.from(`${username}:${password}`, 'utf8').toString(
      'base64'
    );
    return {
      mode: 'basic_auth',
      headers: { Authorization: `Basic ${encoded}` },
    };
  }
  if (rawMode === 'cookie_header') {
    const cookie = (auth?.cookie ?? '').trim();
    if (!cookie || hasControlChars(cookie) || cookie.length > 8192) {
      throw new LinkInventoryError(
        'invalid_url',
        'En-tête Cookie invalide ou manquant.'
      );
    }
    return {
      mode: 'cookie_header',
      headers: { Cookie: cookie },
    };
  }
  if (rawMode === 'custom_header') {
    const headerName = (auth?.headerName ?? '').trim();
    const headerValue = (auth?.headerValue ?? '').trim();
    if (
      !headerName ||
      !/^[A-Za-z0-9-]+$/.test(headerName) ||
      FORBIDDEN_CUSTOM_HEADERS.has(headerName.toLowerCase()) ||
      !headerValue ||
      hasControlChars(headerValue) ||
      headerValue.length > 4096
    ) {
      throw new LinkInventoryError(
        'invalid_url',
        'En-tête personnalisé d’authentification invalide ou non autorisé.'
      );
    }
    return {
      mode: 'custom_header',
      headers: { [headerName]: headerValue },
    };
  }
  if (githubToken && (rawMode === 'github_oauth' || rawMode === 'none')) {
    return {
      mode: rawMode === 'github_oauth' ? 'github_oauth' : 'none',
      headers: {},
      effectiveGithubToken: githubToken,
    };
  }
  return { mode: 'none', headers: {} };
}

const INVENTORY_TTL_MS = 60 * 60 * 1000; // 1 hour
const MAX_INVENTORIES = 100;
const MAX_REDIRECT_HOPS = 5;
const MAX_HTML_BYTES = 4 * 1024 * 1024; // 4 MB
const MAX_DIRECT_FILE_BYTES = 18 * 1024 * 1024; // 18 MB
const MAX_ASSET_BYTES = 6 * 1024 * 1024; // 6 MB per cloned asset
const MAX_TOTAL_CLONE_BYTES = 22 * 1024 * 1024; // 22 MB total cloned payload
const MAX_CLONED_ITEMS = 35;
const MAX_INVENTORY_ITEMS = 120;
const FETCH_TIMEOUT_MS = 12000;

const BLOCKED_HOST_SUFFIXES = [
  '.local',
  '.internal',
  '.localhost',
  '.arpa',
  '.lan',
  '.home',
];

const BLOCKED_EXACT_HOSTS = new Set([
  'localhost',
  'metadata.google.internal',
  'metadata',
  'broadcasthost',
  'ip6-localhost',
  'ip6-loopback',
]);

const DOCUMENT_EXTS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.odt',
  '.ods',
  '.odp',
  '.rtf',
  '.csv',
  '.tsv',
  '.txt',
  '.md',
  '.json',
  '.xml',
  '.epub',
]);

const IMAGE_EXTS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.svg',
  '.avif',
  '.bmp',
  '.ico',
]);

const MEDIA_EXTS = new Set([
  '.mp4',
  '.webm',
  '.mov',
  '.m4v',
  '.mp3',
  '.wav',
  '.ogg',
  '.m4a',
  '.flac',
]);

const ARCHIVE_EXTS = new Set(['.zip', '.tar', '.gz', '.tgz', '.7z', '.rar']);

interface StoredInventoryRecord {
  result: LinkInventoryResult;
  cachedHtml?: string;
  cachedDirectBuffer?: Buffer;
  cachedDirectFilename?: string;
  cachedMarkdown?: string;
  cachedInternalLinks?: Array<{ label: string; url: string }>;
  cachedExternalLinks?: Array<{ label: string; url: string }>;
  githubSourcePath?: string;
  authHeaders?: Record<string, string>;
  authOrigin?: string;
  authGithubToken?: string;
  createdAt: number;
  expiresAt: number;
}

const globalLinkStore = globalThis as typeof globalThis & {
  __soraLinkInventories?: Map<string, StoredInventoryRecord>;
};

const inventories = (globalLinkStore.__soraLinkInventories ??= new Map());

export class LinkInventoryError extends Error {
  code:
    | 'invalid_url'
    | 'blocked_host'
    | 'inventory_required'
    | 'confirmation_required'
    | 'fetch_failed';
  status: number;

  constructor(
    code: LinkInventoryError['code'],
    message: string,
    status = 400
  ) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function cleanupExpiredInventories(): void {
  const now = Date.now();
  for (const [id, rec] of inventories.entries()) {
    if (rec.expiresAt <= now) inventories.delete(id);
  }
}

function enforceInventoryCap(): void {
  if (inventories.size < MAX_INVENTORIES) return;
  const oldest = Array.from(inventories.entries()).sort(
    (a, b) => a[1].createdAt - b[1].createdAt
  );
  while (inventories.size >= MAX_INVENTORIES && oldest.length > 0) {
    const victim = oldest.shift();
    if (victim) inventories.delete(victim[0]);
  }
}

function extractMappedIpv4(ipv6: string): string | null {
  const zoneIdx = ipv6.indexOf('%');
  const clean = (zoneIdx >= 0 ? ipv6.slice(0, zoneIdx) : ipv6).toLowerCase();
  const dotted = clean.match(
    /^(?:::ffff:|(?:0+:){5}ffff:)(\d{1,3}(?:\.\d{1,3}){3})$/
  );
  if (dotted && net.isIPv4(dotted[1])) return dotted[1];
  const hex = clean.match(
    /^(?:::ffff:|(?:0+:){5}ffff:)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/
  );
  if (hex) {
    const hi = Number.parseInt(hex[1], 16);
    const lo = Number.parseInt(hex[2], 16);
    return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
  }
  return null;
}

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (
      parts.length !== 4 ||
      parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)
    ) {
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
    if (mappedV4) return isPrivateOrReservedIp(mappedV4);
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

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new LinkInventoryError(
      'invalid_url',
      'Veuillez fournir un lien HTTP ou HTTPS valide.'
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new LinkInventoryError(
      'invalid_url',
      'Ce lien n’est pas une URL valide. Indiquez une adresse commençant par https:// ou http://.'
    );
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new LinkInventoryError(
      'invalid_url',
      'Seuls les liens web publics http:// et https:// sont pris en charge.'
    );
  }

  if (parsed.username || parsed.password) {
    throw new LinkInventoryError(
      'blocked_host',
      'Les liens contenant des identifiants intégrés ne sont pas autorisés.'
    );
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host) {
    throw new LinkInventoryError('invalid_url', 'Nom d’hôte manquant dans le lien.');
  }
  if (
    BLOCKED_EXACT_HOSTS.has(host) ||
    BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))
  ) {
    throw new LinkInventoryError(
      'blocked_host',
      'Les adresses locales, internes ou privées sont bloquées par mesure de sécurité.',
      403
    );
  }

  if (net.isIP(host) !== 0) {
    if (isPrivateOrReservedIp(host)) {
      throw new LinkInventoryError(
        'blocked_host',
        'Les adresses IP privées ou réservées sont bloquées par mesure de sécurité.',
        403
      );
    }
    return parsed;
  }

  let addresses: Array<{ address: string; family: number }> = [];
  try {
    addresses = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new LinkInventoryError(
      'fetch_failed',
      `Impossible de résoudre le domaine « ${host} ».`,
      400
    );
  }
  if (addresses.length === 0) {
    throw new LinkInventoryError(
      'fetch_failed',
      `Aucune adresse IP publique trouvée pour « ${host} ».`,
      400
    );
  }
  for (const addr of addresses) {
    if (isPrivateOrReservedIp(addr.address)) {
      throw new LinkInventoryError(
        'blocked_host',
        'La destination résout vers un réseau privé ou réservé (accès bloqué).',
        403
      );
    }
  }

  return parsed;
}

async function readResponseBytesWithLimit(
  res: Response,
  maxBytes: number
): Promise<Buffer> {
  const lenHeader = res.headers.get('content-length');
  if (lenHeader) {
    const declared = Number.parseInt(lenHeader, 10);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new LinkInventoryError(
        'fetch_failed',
        `La ressource dépasse la taille maximale autorisée (${Math.round(
          maxBytes / (1024 * 1024)
        )} Mo).`,
        413
      );
    }
  }

  if (!res.body) {
    return Buffer.alloc(0);
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new LinkInventoryError(
          'fetch_failed',
          `La ressource dépasse la limite de lecture (${Math.round(
            maxBytes / (1024 * 1024)
          )} Mo).`,
          413
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks.map((c) => Buffer.from(c)));
}

async function safeFetchPublicUrl(
  rawUrl: string,
  options: {
    maxBytes: number;
    accept?: string;
    timeoutMs?: number;
    headers?: Record<string, string>;
    authOrigin?: string;
  }
): Promise<{
  finalUrl: string;
  statusCode: number;
  contentType: string;
  contentLengthBytes?: number;
  headers: Headers;
  buffer: Buffer;
}> {
  let currentUrl = rawUrl;
  const timeoutMs = options.timeoutMs ?? FETCH_TIMEOUT_MS;
  const initialSafeUrl = await assertSafePublicUrl(rawUrl);
  const allowedCredentialOrigin = options.authOrigin ?? initialSafeUrl.origin;

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
    const safeUrl =
      hop === 0 ? initialSafeUrl : await assertSafePublicUrl(currentUrl);
    // Strip sensitive credential headers if redirecting across origins
    const sameOriginForAuth = safeUrl.origin === allowedCredentialOrigin;
    const mergedHeaders: Record<string, string> = {
      'User-Agent': 'SoraLinkInspector/1.0 (+https://example.invalid)',
      Accept: options.accept ?? '*/*',
      ...(sameOriginForAuth && options.headers ? options.headers : {}),
    };

    let res: Response;
    try {
      res = await fetch(safeUrl.href, {
        method: 'GET',
        redirect: 'manual',
        headers: mergedHeaders,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw new LinkInventoryError(
        'fetch_failed',
        err instanceof Error && err.name === 'TimeoutError'
          ? 'Délai dépassé lors de la lecture du lien distant.'
          : 'Impossible de joindre ce lien distant.',
        502
      );
    }

    if ([301, 302, 303, 307, 308].includes(res.status)) {
      const location = res.headers.get('location');
      if (!location) {
        throw new LinkInventoryError(
          'fetch_failed',
          'Redirection HTTP invalide sans destination.',
          502
        );
      }
      if (hop === MAX_REDIRECT_HOPS) {
        throw new LinkInventoryError(
          'fetch_failed',
          'Trop de redirections successives sur ce lien.',
          502
        );
      }
      currentUrl = new URL(location, safeUrl.href).href;
      continue;
    }

    const contentType = (res.headers.get('content-type') || 'application/octet-stream')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const rawLen = res.headers.get('content-length');
    const contentLengthBytes =
      rawLen && /^\d+$/.test(rawLen) ? Number.parseInt(rawLen, 10) : undefined;

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        throw new LinkInventoryError(
          'fetch_failed',
          `Ce lien est protégé (HTTP ${res.status}). Pour l’inventorier et le cloner avec autorisation, ouvrez « Lien privé avec accès autorisé » dans l’onglet Inventaire & Clone et fournissez un jeton Bearer, un identifiant Basic Auth, un cookie de session, un en-tête personnalisé ou connectez GitHub OAuth.`,
          res.status
        );
      }
      throw new LinkInventoryError(
        'fetch_failed',
        `Le serveur distant a répondu avec le statut HTTP ${res.status}.`,
        res.status >= 400 && res.status < 500 ? 400 : 502
      );
    }

    const buffer = await readResponseBytesWithLimit(res, options.maxBytes);
    return {
      finalUrl: safeUrl.href,
      statusCode: res.status,
      contentType,
      contentLengthBytes: contentLengthBytes ?? buffer.length,
      headers: res.headers,
      buffer,
    };
  }

  throw new LinkInventoryError('fetch_failed', 'Échec de récupération du lien.', 502);
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&amp;/gi, '&');
}

function stripHtmlTags(raw: string): string {
  return decodeHtmlEntities(
    raw
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|noscript|svg|template)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

function parseTagAttributes(attrRaw: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(attrRaw)) !== null) {
    const key = m[1].toLowerCase();
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      continue;
    }
    out[key] = decodeHtmlEntities(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return out;
}

function resolvePublicSubUrl(baseUrl: string, rawRef: string): string | null {
  const trimmed = rawRef.trim();
  if (
    !trimmed ||
    trimmed.startsWith('#') ||
    /^(javascript|data|vbscript|mailto|tel|blob):/i.test(trimmed)
  ) {
    return null;
  }
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    if (resolved.username || resolved.password) return null;
    return resolved.href;
  } catch {
    return null;
  }
}

function getExtFromUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    return path.extname(u.pathname).toLowerCase();
  } catch {
    return '';
  }
}

function filenameFromUrl(rawUrl: string, fallback: string): string {
  try {
    const u = new URL(rawUrl);
    const base = decodeURIComponent(path.basename(u.pathname || ''));
    if (base && base !== '/' && base !== '.') return base;
  } catch {
    // fallback
  }
  return fallback;
}

function sanitizeZipFilename(rawName: string, fallback: string): string {
  const base = rawName
    .replace(/\\/g, '/')
    .split('/')
    .pop() || fallback;
  const cleaned = base
    .replace(/[\x00-\x1f<>:"/\\|?*]+/g, '_')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 90);
  return cleaned || fallback;
}

function sanitizeZipRelativePath(rawPath: string): string | null {
  const normalized = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = normalized
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0 || parts.length > 10) return null;
  const safeParts: string[] = [];
  for (const part of parts) {
    if (part === '.' || part === '..') return null;
    const cleaned = part.replace(/[\x00-\x1f<>:"|?*]+/g, '_').slice(0, 80);
    if (!cleaned) return null;
    safeParts.push(cleaned);
  }
  return safeParts.join('/');
}

function classifyUrlExtension(url: string): LinkResourceCategory | null {
  const ext = getExtFromUrl(url);
  if (!ext) return null;
  if (ARCHIVE_EXTS.has(ext)) return 'archive';
  if (DOCUMENT_EXTS.has(ext)) return 'document';
  if (IMAGE_EXTS.has(ext)) return 'image';
  if (MEDIA_EXTS.has(ext)) return 'media';
  if (ext === '.css') return 'stylesheet';
  if (ext === '.js' || ext === '.mjs') return 'script';
  return null;
}

function extFromMimeType(mime: string): string {
  const map: Record<string, string> = {
    'text/html': 'html',
    'text/plain': 'txt',
    'text/markdown': 'md',
    'text/csv': 'csv',
    'text/css': 'css',
    'application/json': 'json',
    'application/xml': 'xml',
    'text/xml': 'xml',
    'application/pdf': 'pdf',
    'application/zip': 'zip',
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/svg+xml': 'svg',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'audio/mpeg': 'mp3',
    'audio/wav': 'wav',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  };
  return map[mime] || 'bin';
}

function parseContentDispositionFilename(headerVal: string | null): string | null {
  if (!headerVal) return null;
  const utfMatch = headerVal.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (utfMatch) {
    try {
      return decodeURIComponent(utfMatch[1].trim());
    } catch {
      return utfMatch[1].trim();
    }
  }
  const simpleMatch = headerVal.match(/filename\s*=\s*(?:"([^"]+)"|([^;]+))/i);
  return (simpleMatch?.[1] ?? simpleMatch?.[2] ?? '').trim() || null;
}

function parseGitHubLink(
  rawUrl: string
): {
  owner: string;
  repo: string;
  kind: 'repo' | 'tree' | 'blob';
  ref?: string;
  subpath?: string;
} | null {
  try {
    const u = new URL(rawUrl);
    if (u.hostname.toLowerCase() !== 'github.com') return null;
    const parts = u.pathname
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length < 2) return null;
    const owner = parts[0];
    const repo = parts[1].replace(/\.git$/i, '');
    if (!/^[a-zA-Z0-9._-]+$/.test(owner) || !/^[a-zA-Z0-9._-]+$/.test(repo)) {
      return null;
    }
    if (parts[2] === 'tree' && parts[3]) {
      return {
        owner,
        repo,
        kind: 'tree',
        ref: parts[3],
        subpath: parts.slice(4).join('/'),
      };
    }
    if (parts[2] === 'blob' && parts[3]) {
      return {
        owner,
        repo,
        kind: 'blob',
        ref: parts[3],
        subpath: parts.slice(4).join('/'),
      };
    }
    return { owner, repo, kind: 'repo' };
  } catch {
    return null;
  }
}

function buildHtmlInventory(params: {
  inputUrl: string;
  finalUrl: string;
  statusCode: number;
  contentType: string;
  contentLengthBytes: number;
  html: string;
}): StoredInventoryRecord {
  const finalObj = new URL(params.finalUrl);
  const titleMatch = params.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  let title = titleMatch ? stripHtmlTags(titleMatch[1]) : '';
  let description = '';
  let ogImageUrl: string | null = null;

  const langMatch = params.html.match(/<html\b[^>]*\blang\s*=\s*["']([^"']+)["']/i);
  const language = langMatch ? langMatch[1].trim().slice(0, 16) : undefined;

  const metaRe = /<meta\b([^>]*?)>/gi;
  let m: RegExpExecArray | null;
  while ((m = metaRe.exec(params.html)) !== null) {
    const attrs = parseTagAttributes(m[1]);
    const key = (attrs.name || attrs.property || '').toLowerCase();
    const content = (attrs.content || '').trim();
    if (!content) continue;
    if (!title && (key === 'og:title' || key === 'twitter:title')) {
      title = content.slice(0, 180);
    }
    if (
      !description &&
      (key === 'description' || key === 'og:description' || key === 'twitter:description')
    ) {
      description = content.slice(0, 420);
    }
    if (!ogImageUrl && key === 'og:image') {
      ogImageUrl = resolvePublicSubUrl(params.finalUrl, content);
    }
  }

  if (!title) {
    title = finalObj.hostname;
  }

  const headings: Array<{ level: number; text: string }> = [];
  const headingRe = /<h([1-3])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  while ((m = headingRe.exec(params.html)) !== null && headings.length < 35) {
    const text = stripHtmlTags(m[2]).slice(0, 160);
    if (text) headings.push({ level: Number(m[1]), text });
  }

  const fullText = stripHtmlTags(params.html);
  const words = fullText ? fullText.split(/\s+/).filter(Boolean) : [];
  const textWordCount = words.length;
  const textPreview = fullText.slice(0, 900);

  const items: LinkInventoryItem[] = [];
  const seenUrls = new Set<string>();

  const pushItem = (item: Omit<LinkInventoryItem, 'id'>) => {
    const key = `${item.category}:${item.url}`;
    if (seenUrls.has(key)) return;
    if (items.length >= MAX_INVENTORY_ITEMS) return;
    seenUrls.add(key);
    items.push({
      ...item,
      id: `lnk-${items.length + 1}`,
    });
  };

  // Primary HTML page & extracted Markdown always included at top
  pushItem({
    label: `Page HTML (${filenameFromUrl(params.finalUrl, 'index.html')})`,
    url: params.finalUrl,
    category: 'page',
    mimeType: params.contentType,
    sizeBytes: params.contentLengthBytes,
    selectedByDefault: true,
    note: `${textWordCount} mots extraits`,
  });

  if (ogImageUrl) {
    pushItem({
      label: filenameFromUrl(ogImageUrl, 'image-apercu'),
      url: ogImageUrl,
      category: 'image',
      selectedByDefault: true,
      note: 'Image principale (OpenGraph)',
    });
  }

  // Images
  const imgRe = /<img\b([^>]*?)>/gi;
  let imgCount = ogImageUrl ? 1 : 0;
  while ((m = imgRe.exec(params.html)) !== null && imgCount < 45) {
    const attrs = parseTagAttributes(m[1]);
    const ref = attrs.src || attrs['data-src'] || '';
    const resolved = resolvePublicSubUrl(params.finalUrl, ref);
    if (!resolved) continue;
    const altLabel = (attrs.alt || '').trim();
    const label = altLabel
      ? altLabel.slice(0, 70)
      : filenameFromUrl(resolved, 'image');
    const prevLen = items.length;
    pushItem({
      label,
      url: resolved,
      category: 'image',
      selectedByDefault: imgCount < 8,
    });
    if (items.length > prevLen) imgCount += 1;
  }

  // Stylesheets
  const linkRe = /<link\b([^>]*?)>/gi;
  let cssCount = 0;
  while ((m = linkRe.exec(params.html)) !== null && cssCount < 15) {
    const attrs = parseTagAttributes(m[1]);
    const rel = (attrs.rel || '').toLowerCase();
    if (!rel.includes('stylesheet')) continue;
    const resolved = resolvePublicSubUrl(params.finalUrl, attrs.href || '');
    if (!resolved) continue;
    const prevLen = items.length;
    pushItem({
      label: filenameFromUrl(resolved, 'style.css'),
      url: resolved,
      category: 'stylesheet',
      mimeType: 'text/css',
      selectedByDefault: cssCount < 5,
    });
    if (items.length > prevLen) cssCount += 1;
  }

  // Scripts
  const scriptRe = /<script\b([^>]*?)>/gi;
  let jsCount = 0;
  while ((m = scriptRe.exec(params.html)) !== null && jsCount < 15) {
    const attrs = parseTagAttributes(m[1]);
    if (!attrs.src) continue;
    const resolved = resolvePublicSubUrl(params.finalUrl, attrs.src);
    if (!resolved) continue;
    const prevLen = items.length;
    pushItem({
      label: filenameFromUrl(resolved, 'script.js'),
      url: resolved,
      category: 'script',
      mimeType: 'application/javascript',
      selectedByDefault: false,
      note: 'Script externe (optionnel)',
    });
    if (items.length > prevLen) jsCount += 1;
  }

  // Media tags (<video>, <audio>, <source>)
  const mediaRe = /<(video|audio|source)\b([^>]*?)>/gi;
  let mediaCount = 0;
  while ((m = mediaRe.exec(params.html)) !== null && mediaCount < 20) {
    const attrs = parseTagAttributes(m[2]);
    if (!attrs.src) continue;
    const resolved = resolvePublicSubUrl(params.finalUrl, attrs.src);
    if (!resolved) continue;
    const prevLen = items.length;
    pushItem({
      label: filenameFromUrl(resolved, m[1].toLowerCase()),
      url: resolved,
      category: 'media',
      selectedByDefault: false,
      note: `Média <${m[1].toLowerCase()}>`,
    });
    if (items.length > prevLen) mediaCount += 1;
  }

  // Anchor links (documents, archives, media, internal/external links)
  const internalLinks: Array<{ label: string; url: string }> = [];
  const externalLinks: Array<{ label: string; url: string }> = [];
  const seenInternal = new Set<string>();
  const seenExternal = new Set<string>();
  let docCount = 0;
  let archiveCount = 0;

  const anchorRe = /<a\b([^>]*?)>([\s\S]*?)<\/a>/gi;
  while ((m = anchorRe.exec(params.html)) !== null) {
    const attrs = parseTagAttributes(m[1]);
    const resolved = resolvePublicSubUrl(params.finalUrl, attrs.href || '');
    if (!resolved) continue;
    const labelText = stripHtmlTags(m[2]).slice(0, 90);
    const label = labelText || filenameFromUrl(resolved, resolved);
    const extCategory = classifyUrlExtension(resolved);

    if (extCategory === 'document') {
      const prevLen = items.length;
      pushItem({
        label,
        url: resolved,
        category: 'document',
        selectedByDefault: docCount < 8,
        note: getExtFromUrl(resolved).toUpperCase().slice(1) || 'Document',
      });
      if (items.length > prevLen) docCount += 1;
    } else if (extCategory === 'archive') {
      const prevLen = items.length;
      pushItem({
        label,
        url: resolved,
        category: 'archive',
        selectedByDefault: archiveCount < 4,
        note: 'Archive téléchargeable',
      });
      if (items.length > prevLen) archiveCount += 1;
    } else if (extCategory === 'media' && mediaCount < 25) {
      const prevLen = items.length;
      pushItem({
        label,
        url: resolved,
        category: 'media',
        selectedByDefault: false,
        note: 'Fichier média lié',
      });
      if (items.length > prevLen) mediaCount += 1;
    }

    const host = new URL(resolved).hostname.toLowerCase();
    if (host === finalObj.hostname.toLowerCase()) {
      if (!seenInternal.has(resolved) && internalLinks.length < 150) {
        seenInternal.add(resolved);
        internalLinks.push({ label, url: resolved });
      }
    } else if (!seenExternal.has(resolved) && externalLinks.length < 150) {
      seenExternal.add(resolved);
      externalLinks.push({ label, url: resolved });
    }
  }

  // Build readable Markdown snapshot
  const mdLines: string[] = [
    `# ${title}`,
    '',
    `- **Source** : ${params.finalUrl}`,
    `- **Capturé le** : ${new Date().toISOString()}`,
    language ? `- **Langue** : ${language}` : '',
    description ? `\n> ${description}\n` : '',
  ].filter(Boolean);

  if (headings.length > 0) {
    mdLines.push('', '## Structure détectée', '');
    for (const h of headings) {
      mdLines.push(`${'  '.repeat(Math.max(0, h.level - 1))}- ${h.text}`);
    }
  }

  if (fullText) {
    mdLines.push('', '## Contenu textuel extrait', '', fullText.slice(0, 60000));
  }

  const now = Date.now();
  const inventoryId = `inv-${crypto.randomUUID()}`;
  const result: LinkInventoryResult = {
    inventoryId,
    url: params.inputUrl,
    finalUrl: params.finalUrl,
    hostname: finalObj.hostname,
    sourceKind: 'webpage',
    title,
    description: description || undefined,
    language,
    contentType: params.contentType,
    contentLengthBytes: params.contentLengthBytes,
    statusCode: params.statusCode,
    textWordCount,
    textPreview,
    headings,
    counts: {
      documents: docCount,
      images: imgCount,
      media: mediaCount,
      stylesheets: cssCount,
      scripts: jsCount,
      archives: archiveCount,
      codeFiles: 0,
      internalLinks: internalLinks.length,
      externalLinks: externalLinks.length,
    },
    items,
    internalLinksSample: internalLinks.slice(0, 20),
    externalLinksSample: externalLinks.slice(0, 20),
    requiresConfirmationNotice:
      'Inventaire terminé : aucun clonage n’a encore été exécuté. Sélectionnez les éléments souhaités puis demandez le clonage pour générer l’archive ZIP téléchargeable.',
    createdAt: now,
    expiresAt: now + INVENTORY_TTL_MS,
  };

  return {
    result,
    cachedHtml: params.html,
    cachedMarkdown: mdLines.join('\n'),
    cachedInternalLinks: internalLinks,
    cachedExternalLinks: externalLinks,
    createdAt: now,
    expiresAt: now + INVENTORY_TTL_MS,
  };
}

async function buildGitHubInventory(
  inputUrl: string,
  gh: NonNullable<ReturnType<typeof parseGitHubLink>>,
  githubToken?: string
): Promise<StoredInventoryRecord> {
  const apiHeaders: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'SoraLinkInspector/1.0',
  };
  if (githubToken) {
    apiHeaders.Authorization = `Bearer ${githubToken}`;
  }

  const repoMetaRes = await safeFetchPublicUrl(
    `https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}`,
    {
      maxBytes: 1024 * 1024,
      accept: 'application/vnd.github+json',
      headers: apiHeaders,
    }
  );
  const repoMeta = JSON.parse(repoMetaRes.buffer.toString('utf8')) as {
    full_name?: string;
    description?: string | null;
    default_branch?: string;
    language?: string | null;
    size?: number;
    private?: boolean;
  };

  const ref = gh.ref || repoMeta.default_branch || 'main';
  const treeRes = await safeFetchPublicUrl(
    `https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(
      gh.repo
    )}/git/trees/${encodeURIComponent(ref)}?recursive=1`,
    {
      maxBytes: 4 * 1024 * 1024,
      accept: 'application/vnd.github+json',
      headers: apiHeaders,
    }
  );
  const treeJson = JSON.parse(treeRes.buffer.toString('utf8')) as {
    tree?: Array<{ path?: string; type?: string; size?: number }>;
  };

  const subpathNorm = gh.subpath ? gh.subpath.replace(/^\/+|\/+$/g, '') : '';
  const allBlobs = (treeJson.tree ?? []).filter((e) => {
    if (e.type !== 'blob' || !e.path) return false;
    if (!subpathNorm) return true;
    return e.path === subpathNorm || e.path.startsWith(`${subpathNorm}/`);
  });

  const items: LinkInventoryItem[] = allBlobs
    .slice(0, MAX_INVENTORY_ITEMS)
    .map((entry, idx) => {
      const p = entry.path || `file-${idx + 1}`;
      const ext = path.extname(p).toLowerCase();
      const cat: LinkResourceCategory = IMAGE_EXTS.has(ext)
        ? 'image'
        : DOCUMENT_EXTS.has(ext)
        ? 'document'
        : ARCHIVE_EXTS.has(ext)
        ? 'archive'
        : 'code';
      return {
        id: `gh-${idx + 1}`,
        label: p,
        url: `https://github.com/${gh.owner}/${gh.repo}/blob/${encodeURIComponent(
          ref
        )}/${p.split('/').map(encodeURIComponent).join('/')}`,
        category: cat,
        sizeBytes: typeof entry.size === 'number' ? entry.size : undefined,
        selectedByDefault: true,
      };
    });

  const now = Date.now();
  const inventoryId = `inv-${crypto.randomUUID()}`;
  const docCount = items.filter((i) => i.category === 'document').length;
  const imgCount = items.filter((i) => i.category === 'image').length;
  const archCount = items.filter((i) => i.category === 'archive').length;
  const codeCount = items.filter((i) => i.category === 'code').length;

  const result: LinkInventoryResult = {
    inventoryId,
    url: inputUrl,
    finalUrl: inputUrl,
    hostname: 'github.com',
    sourceKind: 'github_repo',
    title: repoMeta.full_name || `${gh.owner}/${gh.repo}`,
    description:
      repoMeta.description ||
      `Dépôt GitHub${repoMeta.language ? ` (${repoMeta.language})` : ''} · branche ${ref}${
        subpathNorm ? ` · sous-dossier ${subpathNorm}` : ''
      }`,
    contentType: 'application/vnd.github+json',
    contentLengthBytes: typeof repoMeta.size === 'number' ? repoMeta.size * 1024 : undefined,
    statusCode: repoMetaRes.statusCode,
    headings: [],
    counts: {
      documents: docCount,
      images: imgCount,
      media: 0,
      stylesheets: 0,
      scripts: 0,
      archives: archCount,
      codeFiles: codeCount,
      internalLinks: 0,
      externalLinks: 0,
    },
    items,
    internalLinksSample: [],
    externalLinksSample: [],
    requiresConfirmationNotice: `Inventaire terminé (${allBlobs.length} fichier${
      allBlobs.length > 1 ? 's' : ''
    } détecté${allBlobs.length > 1 ? 's' : ''}). Aucun clonage n’a encore été exécuté : confirmez pour cloner ce dépôt dans Studio Code et générer son archive ZIP.`,
    createdAt: now,
    expiresAt: now + INVENTORY_TTL_MS,
  };

  return {
    result,
    githubSourcePath: inputUrl,
    createdAt: now,
    expiresAt: now + INVENTORY_TTL_MS,
  };
}

export async function inventoryLinkContent(
  rawUrl: string,
  options?: { githubToken?: string; auth?: PrivateLinkAuthInput }
): Promise<LinkInventoryResult> {
  cleanupExpiredInventories();
  enforceInventoryCap();

  const normalizedUrl = (await assertSafePublicUrl(rawUrl)).href;
  const authSpec = buildAuthorizedHeaders(options?.auth, options?.githubToken);
  const initialOrigin = new URL(normalizedUrl).origin;
  const hasPrivateHeaders = Object.keys(authSpec.headers).length > 0;

  // 1. GitHub repository / folder / file URL
  const gh = parseGitHubLink(normalizedUrl);
  if (gh) {
    try {
      const ghRec = await buildGitHubInventory(
        normalizedUrl,
        gh,
        authSpec.effectiveGithubToken
      );
      if (authSpec.effectiveGithubToken) {
        ghRec.authGithubToken = authSpec.effectiveGithubToken;
        ghRec.result.isPrivateAuthenticated = true;
        ghRec.result.authMode =
          authSpec.mode !== 'none' ? authSpec.mode : 'github_oauth';
      }
      inventories.set(ghRec.result.inventoryId, ghRec);
      return ghRec.result;
    } catch {
      // Fall back to standard webpage inspection if GitHub API is unavailable
    }
  }

  // 2. Fetch remote resource safely with redirect validation + same-origin auth binding
  const fetched = await safeFetchPublicUrl(normalizedUrl, {
    maxBytes: MAX_DIRECT_FILE_BYTES,
    accept:
      'text/html,application/xhtml+xml,application/xml;q=0.9,text/*;q=0.8,*/*;q=0.7',
    headers: hasPrivateHeaders ? authSpec.headers : undefined,
    authOrigin: initialOrigin,
  });

  const finalObj = new URL(fetched.finalUrl);
  const contentType = fetched.contentType;
  const isPrivateAuthenticated = hasPrivateHeaders;
  const storedAuthOrigin =
    hasPrivateHeaders && finalObj.origin === initialOrigin
      ? initialOrigin
      : undefined;

  // 3. HTML webpage
  if (contentType === 'text/html' || contentType === 'application/xhtml+xml') {
    const html = fetched.buffer.subarray(0, MAX_HTML_BYTES).toString('utf8');
    const rec = buildHtmlInventory({
      inputUrl: normalizedUrl,
      finalUrl: fetched.finalUrl,
      statusCode: fetched.statusCode,
      contentType,
      contentLengthBytes: fetched.contentLengthBytes ?? fetched.buffer.length,
      html,
    });
    if (isPrivateAuthenticated) {
      rec.result.isPrivateAuthenticated = true;
      rec.result.authMode = authSpec.mode;
      if (storedAuthOrigin) {
        rec.authHeaders = authSpec.headers;
        rec.authOrigin = storedAuthOrigin;
      }
    }
    inventories.set(rec.result.inventoryId, rec);
    return rec.result;
  }

  // 4. ZIP Archive
  const rawFilename =
    parseContentDispositionFilename(fetched.headers.get('content-disposition')) ||
    filenameFromUrl(fetched.finalUrl, `fichier.${extFromMimeType(contentType)}`);
  const safeName = sanitizeZipFilename(rawFilename, `fichier.${extFromMimeType(contentType)}`);
  const isZip =
    contentType === 'application/zip' ||
    contentType === 'application/x-zip-compressed' ||
    safeName.toLowerCase().endsWith('.zip');

  if (isZip) {
    const zip = await JSZip.loadAsync(fetched.buffer);
    const items: LinkInventoryItem[] = [];
    const entries = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
    let docCount = 0;
    let imgCount = 0;
    let codeCount = 0;

    for (const entryName of entries.slice(0, MAX_INVENTORY_ITEMS)) {
      const safeRel = sanitizeZipRelativePath(entryName);
      if (!safeRel) continue;
      const ext = path.extname(safeRel).toLowerCase();
      const cat: LinkResourceCategory = IMAGE_EXTS.has(ext)
        ? 'image'
        : DOCUMENT_EXTS.has(ext)
        ? 'document'
        : MEDIA_EXTS.has(ext)
        ? 'media'
        : 'code';
      if (cat === 'document') docCount += 1;
      if (cat === 'image') imgCount += 1;
      if (cat === 'code') codeCount += 1;
      items.push({
        id: `zip-${items.length + 1}`,
        label: safeRel,
        url: fetched.finalUrl,
        category: cat,
        selectedByDefault: true,
      });
    }

    const now = Date.now();
    const inventoryId = `inv-${crypto.randomUUID()}`;
    const result: LinkInventoryResult = {
      inventoryId,
      url: normalizedUrl,
      finalUrl: fetched.finalUrl,
      hostname: finalObj.hostname,
      sourceKind: 'zip_archive',
      title: safeName,
      description: `Archive ZIP contenant ${entries.length} fichier${
        entries.length > 1 ? 's' : ''
      }.`,
      contentType,
      contentLengthBytes: fetched.buffer.length,
      statusCode: fetched.statusCode,
      headings: [],
      counts: {
        documents: docCount,
        images: imgCount,
        media: 0,
        stylesheets: 0,
        scripts: 0,
        archives: 1,
        codeFiles: codeCount,
        internalLinks: 0,
        externalLinks: 0,
      },
      items,
      internalLinksSample: [],
      externalLinksSample: [],
      isPrivateAuthenticated: isPrivateAuthenticated || undefined,
      authMode: isPrivateAuthenticated ? authSpec.mode : undefined,
      requiresConfirmationNotice:
        'Inventaire de l’archive ZIP terminé. Aucun clonage n’a encore été effectué : confirmez pour cloner et enregistrer cette archive.',
      createdAt: now,
      expiresAt: now + INVENTORY_TTL_MS,
    };

    inventories.set(inventoryId, {
      result,
      cachedDirectBuffer: fetched.buffer,
      cachedDirectFilename: safeName,
      authHeaders: storedAuthOrigin ? authSpec.headers : undefined,
      authOrigin: storedAuthOrigin,
      createdAt: now,
      expiresAt: now + INVENTORY_TTL_MS,
    });
    return result;
  }

  // 5. Direct file (PDF, image, document, JSON, CSV, text, video, audio...)
  const ext = path.extname(safeName).toLowerCase();
  const isTextLike =
    contentType.startsWith('text/') ||
    contentType === 'application/json' ||
    contentType === 'application/xml' ||
    ext === '.md' ||
    ext === '.csv' ||
    ext === '.json' ||
    ext === '.txt';

  let textPreview: string | undefined;
  let textWordCount: number | undefined;
  if (isTextLike) {
    const rawText = fetched.buffer.subarray(0, 64 * 1024).toString('utf8');
    textPreview = rawText.trim().slice(0, 900);
    textWordCount = rawText.trim()
      ? rawText.trim().split(/\s+/).filter(Boolean).length
      : 0;
  }

  const category: LinkResourceCategory =
    contentType.startsWith('image/') || IMAGE_EXTS.has(ext)
      ? 'image'
      : contentType.startsWith('video/') ||
        contentType.startsWith('audio/') ||
        MEDIA_EXTS.has(ext)
      ? 'media'
      : 'document';

  const now = Date.now();
  const inventoryId = `inv-${crypto.randomUUID()}`;
  const result: LinkInventoryResult = {
    inventoryId,
    url: normalizedUrl,
    finalUrl: fetched.finalUrl,
    hostname: finalObj.hostname,
    sourceKind: 'direct_file',
    title: safeName,
    description: `Fichier direct (${contentType}) hébergé sur ${finalObj.hostname}.`,
    contentType,
    contentLengthBytes: fetched.buffer.length,
    statusCode: fetched.statusCode,
    textWordCount,
    textPreview,
    headings: [],
    counts: {
      documents: category === 'document' ? 1 : 0,
      images: category === 'image' ? 1 : 0,
      media: category === 'media' ? 1 : 0,
      stylesheets: 0,
      scripts: 0,
      archives: 0,
      codeFiles: 0,
      internalLinks: 0,
      externalLinks: 0,
    },
    items: [
      {
        id: 'file-1',
        label: safeName,
        url: fetched.finalUrl,
        category,
        mimeType: contentType,
        sizeBytes: fetched.buffer.length,
        selectedByDefault: true,
      },
    ],
    internalLinksSample: [],
    externalLinksSample: [],
    isPrivateAuthenticated: isPrivateAuthenticated || undefined,
    authMode: isPrivateAuthenticated ? authSpec.mode : undefined,
    requiresConfirmationNotice:
      'Inventaire du fichier terminé. Aucun clonage n’a encore été exécuté : confirmez pour cloner et archiver ce contenu.',
    createdAt: now,
    expiresAt: now + INVENTORY_TTL_MS,
  };

  inventories.set(inventoryId, {
    result,
    cachedDirectBuffer: fetched.buffer,
    cachedDirectFilename: safeName,
    authHeaders: storedAuthOrigin ? authSpec.headers : undefined,
    authOrigin: storedAuthOrigin,
    createdAt: now,
    expiresAt: now + INVENTORY_TTL_MS,
  });
  return result;
}

export async function cloneLinkFromInventory(options: {
  inventoryId: string;
  explicitConfirmed: boolean;
  selectedItemIds?: string[];
  selectedCategories?: LinkResourceCategory[];
  customName?: string;
  githubToken?: string;
}): Promise<LinkCloneResult> {
  if (!options.explicitConfirmed) {
    throw new LinkInventoryError(
      'confirmation_required',
      'Confirmation explicite requise : présentez d’abord l’inventaire à l’utilisateur et attendez sa demande de clonage.',
      400
    );
  }

  cleanupExpiredInventories();
  const rec = inventories.get(options.inventoryId.trim());
  if (!rec) {
    throw new LinkInventoryError(
      'inventory_required',
      'Aucun inventaire actif trouvé pour ce lien (ou inventaire expiré). Lancez d’abord l’inventaire du lien avant de le cloner.',
      404
    );
  }

  const inv = rec.result;
  const cloneTitle = (options.customName || inv.title || inv.hostname)
    .trim()
    .slice(0, 120);

  // Special case: GitHub repository -> clone into Studio Code AND expose shareable ZIP
  if (inv.sourceKind === 'github_repo' && rec.githubSourcePath) {
    const ghClone = await cloneProjectFromPath({
      sourcePath: rec.githubSourcePath,
      customName: cloneTitle,
      githubToken: rec.authGithubToken || options.githubToken,
    });
    if (ghClone.status !== 'cloned') {
      throw new LinkInventoryError('fetch_failed', ghClone.message, 400);
    }
    const project: CodeProject = ghClone.project;

    const zip = new JSZip();
    for (const f of project.files) {
      const safeRel = sanitizeZipRelativePath(f.path);
      if (safeRel) zip.file(safeRel, f.content);
    }
    const clonedFiles = project.files.map((f) => ({
      path: f.path,
      category: 'code' as LinkResourceCategory,
      sizeBytes: f.sizeBytes,
    }));
    zip.file(
      'MANIFEST.json',
      JSON.stringify(
        {
          sourceUrl: inv.url,
          title: cloneTitle,
          sourceKind: inv.sourceKind,
          clonedAt: new Date().toISOString(),
          clonedCount: clonedFiles.length,
        },
        null,
        2
      )
    );
    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });
    const share = createUploadShare({
      buffer: zipBuffer,
      originalName: `${sanitizeZipFilename(cloneTitle, 'depot-github')}.zip`,
      mimeType: 'application/zip',
      kind: 'archive',
      fileExtension: 'zip',
      title: `Clone · ${cloneTitle}`,
      subtitle: `Dépôt GitHub cloné (${project.totalFiles} fichiers)`,
      summary: `Clone complet depuis ${inv.url}`,
      entryCount: project.totalFiles,
      entriesPreview: project.files.slice(0, 20).map((f) => f.path),
      createdBy: 'sora',
    });

    return {
      inventoryId: inv.inventoryId,
      sourceUrl: inv.url,
      sourceKind: inv.sourceKind,
      title: cloneTitle,
      clonedCount: project.totalFiles,
      skippedCount: 0,
      totalBytes: zipBuffer.length,
      clonedFiles: clonedFiles.slice(0, 50),
      skippedItems: [],
      share,
      codeProject: project,
      completedAt: Date.now(),
    };
  }

  // Standard Web Page / Direct File / ZIP archive clone
  const zip = new JSZip();
  const clonedFiles: LinkCloneResult['clonedFiles'] = [];
  const skippedItems: LinkCloneResult['skippedItems'] = [];
  const usedPaths = new Set<string>();
  let totalBytes = 0;

  const reserveZipPath = (folder: string, rawFilename: string, fallback: string): string => {
    const cleanName = sanitizeZipFilename(rawFilename, fallback);
    const base = folder ? `${folder}/${cleanName}` : cleanName;
    if (!usedPaths.has(base)) {
      usedPaths.add(base);
      return base;
    }
    const ext = path.extname(cleanName);
    const stem = cleanName.slice(0, cleanName.length - ext.length);
    for (let i = 2; i < 500; i += 1) {
      const candidate = folder
        ? `${folder}/${stem}-${i}${ext}`
        : `${stem}-${i}${ext}`;
      if (!usedPaths.has(candidate)) {
        usedPaths.add(candidate);
        return candidate;
      }
    }
    const fallbackPath = folder ? `${folder}/${Date.now()}-${cleanName}` : `${Date.now()}-${cleanName}`;
    usedPaths.add(fallbackPath);
    return fallbackPath;
  };

  if (inv.sourceKind === 'direct_file' || inv.sourceKind === 'zip_archive') {
    const fileBuf = rec.cachedDirectBuffer;
    const filename = sanitizeZipFilename(
      rec.cachedDirectFilename || inv.title,
      `fichier.${extFromMimeType(inv.contentType)}`
    );
    if (!fileBuf) {
      throw new LinkInventoryError(
        'inventory_required',
        'Le fichier en cache a expiré. Relancez l’inventaire du lien.',
        404
      );
    }
    const entryPath = reserveZipPath('fichier', filename, 'contenu.bin');
    zip.file(entryPath, fileBuf);
    totalBytes += fileBuf.length;
    clonedFiles.push({
      path: entryPath,
      category: inv.sourceKind === 'zip_archive' ? 'archive' : 'document',
      sizeBytes: fileBuf.length,
    });
  } else {
    // Webpage cloning
    const selectedIdSet =
      Array.isArray(options.selectedItemIds) && options.selectedItemIds.length > 0
        ? new Set(options.selectedItemIds)
        : null;
    const selectedCatSet =
      Array.isArray(options.selectedCategories) && options.selectedCategories.length > 0
        ? new Set(options.selectedCategories)
        : null;

    const shouldCloneItem = (item: LinkInventoryItem): boolean => {
      if (selectedIdSet) return selectedIdSet.has(item.id);
      if (selectedCatSet) return selectedCatSet.has(item.category);
      return item.selectedByDefault;
    };

    if (rec.cachedHtml) {
      const htmlBuf = Buffer.from(rec.cachedHtml, 'utf8');
      zip.file('index.html', htmlBuf);
      usedPaths.add('index.html');
      totalBytes += htmlBuf.length;
      clonedFiles.push({
        path: 'index.html',
        category: 'page',
        sizeBytes: htmlBuf.length,
      });
    }

    if (rec.cachedMarkdown) {
      const mdBuf = Buffer.from(rec.cachedMarkdown, 'utf8');
      zip.file('contenu.md', mdBuf);
      usedPaths.add('contenu.md');
      totalBytes += mdBuf.length;
      clonedFiles.push({
        path: 'contenu.md',
        category: 'document',
        sizeBytes: mdBuf.length,
      });
    }

    if (
      (rec.cachedInternalLinks && rec.cachedInternalLinks.length > 0) ||
      (rec.cachedExternalLinks && rec.cachedExternalLinks.length > 0)
    ) {
      const linksBuf = Buffer.from(
        JSON.stringify(
          {
            sourceUrl: inv.finalUrl,
            internalLinks: rec.cachedInternalLinks ?? [],
            externalLinks: rec.cachedExternalLinks ?? [],
          },
          null,
          2
        ),
        'utf8'
      );
      zip.file('liens.json', linksBuf);
      usedPaths.add('liens.json');
      totalBytes += linksBuf.length;
      clonedFiles.push({
        path: 'liens.json',
        category: 'link',
        sizeBytes: linksBuf.length,
      });
    }

    const targets = inv.items.filter(
      (item: LinkInventoryItem) =>
        item.category !== 'page' && shouldCloneItem(item)
    );

    const folderForCategory = (cat: LinkResourceCategory): string => {
      switch (cat) {
        case 'image':
          return 'images';
        case 'document':
          return 'documents';
        case 'archive':
          return 'archives';
        case 'media':
          return 'media';
        case 'stylesheet':
          return 'styles';
        case 'script':
          return 'scripts';
        default:
          return 'ressources';
      }
    };

    for (const item of targets) {
      if (clonedFiles.length >= MAX_CLONED_ITEMS) {
        skippedItems.push({
          label: item.label,
          url: item.url,
          reason: `Limite atteinte (${MAX_CLONED_ITEMS} fichiers max par archive).`,
        });
        continue;
      }
      const remainingBudget = MAX_TOTAL_CLONE_BYTES - totalBytes;
      if (remainingBudget < 64 * 1024) {
        skippedItems.push({
          label: item.label,
          url: item.url,
          reason: 'Budget maximal de l’archive atteint (22 Mo).',
        });
        continue;
      }

      try {
        const asset = await safeFetchPublicUrl(item.url, {
          maxBytes: Math.min(MAX_ASSET_BYTES, remainingBudget),
          timeoutMs: 8000,
          headers:
            rec.authHeaders && rec.authOrigin ? rec.authHeaders : undefined,
          authOrigin: rec.authOrigin,
        });
        const ext = extFromMimeType(asset.contentType);
        const fallbackName = `${item.id}.${ext}`;
        const urlName = filenameFromUrl(asset.finalUrl, fallbackName);
        const entryName = path.extname(urlName) ? urlName : `${urlName}.${ext}`;
        const entryPath = reserveZipPath(
          folderForCategory(item.category),
          entryName,
          fallbackName
        );
        zip.file(entryPath, asset.buffer);
        totalBytes += asset.buffer.length;
        clonedFiles.push({
          path: entryPath,
          category: item.category,
          sizeBytes: asset.buffer.length,
        });
      } catch (err) {
        skippedItems.push({
          label: item.label,
          url: item.url,
          reason:
            err instanceof Error
              ? err.message
              : 'Ressource distante inaccessible ou protégée.',
        });
      }
    }
  }

  // Always write manifest & readable French inventory report
  const manifestObj = {
    sourceUrl: inv.url,
    finalUrl: inv.finalUrl,
    title: cloneTitle,
    sourceKind: inv.sourceKind,
    clonedAt: new Date().toISOString(),
    clonedCount: clonedFiles.length,
    skippedCount: skippedItems.length,
    clonedFiles,
    skippedItems,
  };
  zip.file('MANIFEST.json', JSON.stringify(manifestObj, null, 2));

  const invReportLines = [
    `# Inventaire & Clone — ${cloneTitle}`,
    '',
    `- **URL source** : ${inv.finalUrl}`,
    `- **Type** : ${inv.sourceKind}`,
    `- **Date** : ${new Date().toISOString()}`,
    `- **Éléments clonés** : ${clonedFiles.length}`,
    `- **Éléments ignorés** : ${skippedItems.length}`,
    '',
    '## Fichiers inclus dans cette archive',
    '',
    ...clonedFiles.map((f) => `- \`${f.path}\` (${f.category}, ${f.sizeBytes} o)`),
  ];
  if (skippedItems.length > 0) {
    invReportLines.push('', '## Éléments non récupérés', '');
    for (const s of skippedItems) {
      invReportLines.push(`- ${s.label} — ${s.reason}`);
    }
  }
  zip.file('INVENTAIRE.md', invReportLines.join('\n'));

  const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });
  const zipName = `${sanitizeZipFilename(cloneTitle, 'clone-lien')}.zip`;

  const share = createUploadShare({
    buffer: zipBuffer,
    originalName: zipName,
    mimeType: 'application/zip',
    kind: 'archive',
    fileExtension: 'zip',
    title: `Clone · ${cloneTitle}`,
    subtitle: `${clonedFiles.length} élément${
      clonedFiles.length > 1 ? 's' : ''
    } cloné${clonedFiles.length > 1 ? 's' : ''} depuis ${inv.hostname}`,
    summary: `Archive clonée à partir de ${inv.finalUrl} (inclut MANIFEST.json et INVENTAIRE.md).`,
    entryCount: clonedFiles.length,
    entriesPreview: clonedFiles.slice(0, 20).map((f) => f.path),
    createdBy: 'sora',
  });

  return {
    inventoryId: inv.inventoryId,
    sourceUrl: inv.finalUrl,
    sourceKind: inv.sourceKind,
    title: cloneTitle,
    clonedCount: clonedFiles.length,
    skippedCount: skippedItems.length,
    totalBytes: zipBuffer.length,
    clonedFiles,
    skippedItems,
    share,
    completedAt: Date.now(),
  };
}
