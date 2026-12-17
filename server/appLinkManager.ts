import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  ManagedAppLink,
  ManagedAppLinkKind,
  SharedResource,
  UnifiedAppLinkItem,
} from '../src/types/sora.ts';
import { listCodeProjects } from './codeStudio.ts';
import {
  findShareByIdOrSlug,
  listShares,
  updateSharePublicLink,
} from './shareStore.ts';

function resolveLinksFilePath(): string | null {
  const candidates = [
    process.env.SORA_DATA_DIR
      ? path.resolve(process.env.SORA_DATA_DIR, 'app-links.json')
      : path.resolve(process.cwd(), 'data', 'app-links.json'),
    path.join(os.tmpdir(), 'sora-data', 'app-links.json'),
  ];

  for (const filePath of candidates) {
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.accessSync(path.dirname(filePath), fs.constants.W_OK);
      return filePath;
    } catch {
      // Try next writable directory
    }
  }
  return null;
}

const LINKS_FILE_PATH = resolveLinksFilePath();

interface PersistedLinkStore {
  links: ManagedAppLink[];
  shareDisabledReasons: Record<string, string>;
}

const managedLinks = new Map<string, ManagedAppLink>();
const shareDisabledReasons = new Map<string, string>();

// Critical paths that can NEVER be disabled so Babacar never locks himself out of Sora.
const CRITICAL_PROTECTED_PREFIXES = [
  '/api/health',
  '/api/auth',
  '/api/app-links',
  '/api/shares',
  '/api/chat',
  '/api/voices',
  '/api/upload',
  '/api/memories',
  '/ws',
  '/assets',
  '/src',
  '/@vite',
  '/@fs',
  '/@react-refresh',
  '/node_modules',
  '/auth/callback',
];

const RESERVED_SLUGS = new Set([
  'api',
  'auth',
  'assets',
  'share',
  'shares',
  'ws',
  'l',
  'src',
  'health',
]);

function loadLinksFromDisk() {
  if (!LINKS_FILE_PATH) return;
  try {
    if (!fs.existsSync(LINKS_FILE_PATH)) return;
    const raw = fs.readFileSync(LINKS_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedLinkStore>;
    if (Array.isArray(parsed.links)) {
      for (const item of parsed.links) {
        if (item?.id && item?.slug && item?.targetUrl) {
          managedLinks.set(item.id, item);
        }
      }
    }
    if (
      parsed.shareDisabledReasons &&
      typeof parsed.shareDisabledReasons === 'object'
    ) {
      for (const [key, value] of Object.entries(parsed.shareDisabledReasons)) {
        if (typeof value === 'string' && value.trim()) {
          shareDisabledReasons.set(key, value.trim());
        }
      }
    }
  } catch {
    // Ignore corrupted persistence on boot
  }
}

function persistLinksToDisk() {
  if (!LINKS_FILE_PATH) return;
  try {
    const payload: PersistedLinkStore = {
      links: Array.from(managedLinks.values()).sort(
        (a, b) => b.updatedAt - a.updatedAt
      ),
      shareDisabledReasons: Object.fromEntries(shareDisabledReasons.entries()),
    };
    fs.writeFileSync(LINKS_FILE_PATH, JSON.stringify(payload, null, 2), 'utf8');
  } catch {
    // Best-effort persistence
  }
}

loadLinksFromDisk();

function sanitizeSlug(raw: string): string {
  const cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
  if (!cleaned || cleaned.length < 2 || RESERVED_SLUGS.has(cleaned)) {
    return `app-${crypto.randomBytes(3).toString('hex')}`;
  }
  return cleaned;
}

function ensureUniqueSlug(desired: string, excludeId?: string): string {
  const base = sanitizeSlug(desired);
  let candidate = base;
  let counter = 2;
  while (
    Array.from(managedLinks.values()).some(
      (link) => link.slug === candidate && link.id !== excludeId
    )
  ) {
    candidate = `${base.slice(0, 48)}-${counter}`;
    counter += 1;
  }
  return candidate;
}

function normalizePathOnly(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  const collapsed = pathname.replace(/\/+/g, '/');
  return collapsed.length > 1 && collapsed.endsWith('/')
    ? collapsed.slice(0, -1)
    : collapsed;
}

export function isCriticalProtectedPath(pathname: string): boolean {
  const normalized = normalizePathOnly(pathname).toLowerCase();
  if (normalized === '/' || normalized === '/index.html') return true;
  if (normalized === '/api/shares') return true;
  return CRITICAL_PROTECTED_PREFIXES.some(
    (prefix) =>
      normalized === prefix || normalized.startsWith(`${prefix}/`)
  );
}

export function stripTrailingUrlPunctuation(raw: string): string {
  let s = raw.trim();
  // Strip wrapping <...> or quotes
  if (
    (s.startsWith('<') && s.endsWith('>')) ||
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    s = s.slice(1, -1).trim();
  }
  while (s.length > 0 && /[.,;!?)'"\]]$/.test(s)) {
    // Keep balanced closing parenthesis if there is an opening one inside the URL
    if (s.endsWith(')')) {
      const opens = (s.match(/\(/g) ?? []).length;
      const closes = (s.match(/\)/g) ?? []).length;
      if (opens >= closes) break;
    }
    s = s.slice(0, -1);
  }
  return s.trim();
}

function normalizeUrlForComparison(raw: string): string {
  const cleaned = stripTrailingUrlPunctuation(raw);
  if (cleaned.startsWith('/')) {
    return normalizePathOnly(cleaned).toLowerCase();
  }
  try {
    const u = new URL(cleaned);
    const pathname =
      u.pathname === '/' ? '' : normalizePathOnly(u.pathname);
    return `${u.protocol.toLowerCase()}//${u.host.toLowerCase()}${pathname}${u.search}`;
  } catch {
    return cleaned.toLowerCase();
  }
}

export function validateLinkTargetUrl(raw: unknown):
  | {
      ok: true;
      targetUrl: string;
      kind: ManagedAppLinkKind;
    }
  | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'L’URL ou le chemin du lien est requis.' };
  }
  const trimmed = stripTrailingUrlPunctuation(raw);
  if (!trimmed || trimmed.length > 2048 || /[\x00-\x1f\x7f]/.test(trimmed)) {
    return { ok: false, error: 'Lien invalide ou caractères non autorisés.' };
  }

  // Reject dangerous schemes and protocol-relative URLs
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return { ok: false, error: 'Format de chemin relatif invalide.' };
  }
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return { ok: false, error: 'Protocole non autorisé pour un lien d’application.' };
  }

  if (trimmed.startsWith('/')) {
    let parsedLocal: URL;
    try {
      parsedLocal = new URL(trimmed, 'http://sora.local');
    } catch {
      return { ok: false, error: 'Chemin interne invalide.' };
    }
    const cleanPath = normalizePathOnly(parsedLocal.pathname);
    if (isCriticalProtectedPath(cleanPath)) {
      return {
        ok: false,
        error:
          'Par sécurité, ce chemin critique d’administration ou d’authentification ne peut pas être désactivé.',
      };
    }
    const fullLocal = `${cleanPath}${parsedLocal.search}`;
    const kind: ManagedAppLinkKind = cleanPath.startsWith('/api/studio/')
      ? 'studio'
      : 'route';
    return { ok: true, targetUrl: fullLocal, kind };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error:
        'Indiquez une URL complète (https://...) ou un chemin interne commençant par /.',
    };
  }

  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    return {
      ok: false,
      error: 'Seuls les liens http://, https:// ou chemins internes /... sont pris en charge.',
    };
  }

  const normalizedPathname =
    parsedUrl.pathname === '/' ? '/' : normalizePathOnly(parsedUrl.pathname);
  const canonicalExternal = `${parsedUrl.protocol.toLowerCase()}//${parsedUrl.host.toLowerCase()}${
    normalizedPathname === '/' && !parsedUrl.search && !parsedUrl.hash
      ? ''
      : normalizedPathname
  }${parsedUrl.search}${parsedUrl.hash}`;

  return {
    ok: true,
    targetUrl: canonicalExternal,
    kind: 'external',
  };
}

function defaultLabelFromTarget(targetUrl: string): string {
  if (targetUrl.startsWith('/')) {
    return `Route ${targetUrl}`;
  }
  try {
    const u = new URL(targetUrl);
    const cleanPath = u.pathname && u.pathname !== '/' ? u.pathname : '';
    return `${u.hostname}${cleanPath}`.slice(0, 90);
  } catch {
    return targetUrl.slice(0, 90);
  }
}

export function getShareDisabledReason(shareId: string): string | undefined {
  return shareDisabledReasons.get(shareId);
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderDisabledLinkHtml(options: {
  title?: string;
  targetLabel?: string;
  reason?: string;
}): string {
  const safeTitle = escapeHtml(
    options.title?.trim() || 'Lien temporairement désactivé'
  );
  const safeLabel = options.targetLabel
    ? escapeHtml(options.targetLabel.trim())
    : '';
  const safeReason = escapeHtml(
    options.reason?.trim() ||
      'Ce lien d’application a été mis en pause temporairement par son propriétaire via Sora. Il pourra être réactivé à tout moment.'
  );

  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex,nofollow" />
  <title>${safeTitle} · Sora</title>
  <style>
    :root { color-scheme: light dark; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
      background: #F6F6F3;
      color: #18181B;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    main {
      width: 100%;
      max-width: 480px;
      background: #FFFFFF;
      border: 1px solid #E5E4DE;
      border-radius: 20px;
      padding: 32px 28px;
      box-shadow: 0 12px 32px rgba(24, 24, 27, 0.06);
    }
    .badge {
      display: inline-block;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.02em;
      padding: 5px 10px;
      border-radius: 8px;
      background: #FEF2F2;
      color: #B91C1C;
      border: 1px solid #FECACA;
      margin-bottom: 16px;
    }
    h1 {
      margin: 0 0 10px 0;
      font-size: 21px;
      line-height: 1.3;
    }
    .target {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      color: #52525B;
      background: #FAF9F6;
      border: 1px solid #E6E5DF;
      border-radius: 10px;
      padding: 8px 12px;
      margin: 0 0 14px 0;
      word-break: break-all;
    }
    p {
      margin: 0 0 22px 0;
      font-size: 14px;
      line-height: 1.6;
      color: #52525B;
    }
    a.back {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 10px 16px;
      border-radius: 10px;
      background: #0F766E;
      color: #FFFFFF;
      font-size: 13px;
      font-weight: 600;
      text-decoration: none;
    }
    a.back:hover { background: #115E59; }
    @media (prefers-color-scheme: dark) {
      body { background: #0E1215; color: #F5F4EF; }
      main { background: #151A1E; border-color: #252D33; }
      .badge { background: #2C1618; color: #FCA5A5; border-color: #7F1D1D; }
      .target { background: #101417; border-color: #252D33; color: #9CA3AF; }
      p { color: #A1A8B0; }
    }
  </style>
</head>
<body>
  <main>
    <div class="badge">Accès suspendu temporairement</div>
    <h1>${safeTitle}</h1>
    ${safeLabel ? `<div class="target">${safeLabel}</div>` : ''}
    <p>${safeReason}</p>
    <a class="back" href="/">Retourner à Sora</a>
  </main>
</body>
</html>`;
}

export function listManagedAppLinks(): ManagedAppLink[] {
  return Array.from(managedLinks.values()).sort(
    (a, b) => b.updatedAt - a.updatedAt
  );
}

export function findManagedAppLinkByIdOrSlug(
  idOrSlug: string
): ManagedAppLink | null {
  const needle = idOrSlug.trim().replace(/^\/?l\//i, '').toLowerCase();
  if (!needle) return null;
  const direct = managedLinks.get(idOrSlug.trim());
  if (direct) return direct;
  for (const link of managedLinks.values()) {
    if (link.slug.toLowerCase() === needle) return link;
  }
  return null;
}

export function createOrUpdateManagedAppLink(input: {
  label?: string;
  targetUrl: string;
  slug?: string;
  enabled?: boolean;
  disabledReason?: string;
}):
  | { ok: true; link: ManagedAppLink; created: boolean }
  | { ok: false; error: string } {
  const validated = validateLinkTargetUrl(input.targetUrl);
  if (!validated.ok) return validated;

  const normalizedTargetLower = normalizeUrlForComparison(validated.targetUrl);
  const existing = Array.from(managedLinks.values()).find(
    (l) => normalizeUrlForComparison(l.targetUrl) === normalizedTargetLower
  );

  const now = Date.now();
  const nextEnabled =
    typeof input.enabled === 'boolean'
      ? input.enabled
      : existing
      ? existing.enabled
      : true;
  const cleanReason =
    typeof input.disabledReason === 'string' && input.disabledReason.trim()
      ? input.disabledReason.trim().slice(0, 280)
      : undefined;

  if (existing) {
    existing.label =
      input.label?.trim() || existing.label || defaultLabelFromTarget(validated.targetUrl);
    if (input.slug?.trim()) {
      existing.slug = ensureUniqueSlug(input.slug.trim(), existing.id);
      if (existing.kind === 'external') {
        existing.publicUrl = `/l/${existing.slug}`;
      }
    }
    existing.enabled = nextEnabled;
    existing.disabledReason = nextEnabled
      ? undefined
      : cleanReason ?? existing.disabledReason;
    existing.disabledAt = nextEnabled ? undefined : existing.disabledAt ?? now;
    existing.updatedAt = now;
    persistLinksToDisk();
    return { ok: true, link: existing, created: false };
  }

  const label =
    input.label?.trim() || defaultLabelFromTarget(validated.targetUrl);
  const slug = ensureUniqueSlug(input.slug?.trim() || label);
  const id = `lnk-${crypto.randomBytes(5).toString('hex')}`;
  const publicUrl =
    validated.kind === 'external' ? `/l/${slug}` : validated.targetUrl;

  const link: ManagedAppLink = {
    id,
    slug,
    label,
    targetUrl: validated.targetUrl,
    publicUrl,
    kind: validated.kind,
    enabled: nextEnabled,
    disabledReason: nextEnabled ? undefined : cleanReason,
    disabledAt: nextEnabled ? undefined : now,
    createdAt: now,
    updatedAt: now,
  };
  managedLinks.set(link.id, link);
  persistLinksToDisk();
  return { ok: true, link, created: true };
}

export function patchManagedAppLink(
  idOrSlug: string,
  patch: {
    enabled?: boolean;
    disabledReason?: string;
    label?: string;
    slug?: string;
    targetUrl?: string;
  }
): { ok: true; link: ManagedAppLink } | { ok: false; error: string } {
  const link = findManagedAppLinkByIdOrSlug(idOrSlug);
  if (!link) {
    return { ok: false, error: 'Lien d’application introuvable.' };
  }

  if (typeof patch.targetUrl === 'string' && patch.targetUrl.trim()) {
    const validated = validateLinkTargetUrl(patch.targetUrl);
    if (!validated.ok) return validated;
    link.targetUrl = validated.targetUrl;
    link.kind = validated.kind;
    link.publicUrl =
      validated.kind === 'external' ? `/l/${link.slug}` : validated.targetUrl;
  }

  if (typeof patch.slug === 'string' && patch.slug.trim()) {
    link.slug = ensureUniqueSlug(patch.slug.trim(), link.id);
    if (link.kind === 'external') {
      link.publicUrl = `/l/${link.slug}`;
    }
  }

  if (typeof patch.label === 'string' && patch.label.trim()) {
    link.label = patch.label.trim().slice(0, 120);
  }

  const now = Date.now();
  if (typeof patch.enabled === 'boolean') {
    link.enabled = patch.enabled;
    if (patch.enabled) {
      link.disabledReason = undefined;
      link.disabledAt = undefined;
    } else {
      link.disabledAt = link.disabledAt ?? now;
      if (typeof patch.disabledReason === 'string' && patch.disabledReason.trim()) {
        link.disabledReason = patch.disabledReason.trim().slice(0, 280);
      }
    }
  } else if (
    !link.enabled &&
    typeof patch.disabledReason === 'string' &&
    patch.disabledReason.trim()
  ) {
    link.disabledReason = patch.disabledReason.trim().slice(0, 280);
  }

  link.updatedAt = now;
  persistLinksToDisk();
  return { ok: true, link };
}

export function deleteManagedAppLink(idOrSlug: string): boolean {
  const link = findManagedAppLinkByIdOrSlug(idOrSlug);
  if (!link) return false;
  managedLinks.delete(link.id);
  persistLinksToDisk();
  return true;
}

/**
 * Checks whether an incoming HTTP request path targets any temporarily disabled
 * managed route, Studio download link, or /l/:slug gateway link.
 */
export function findDisabledAppLinkForRequest(
  rawPathname: string
): ManagedAppLink | null {
  const reqPath = normalizePathOnly(rawPathname);
  if (!reqPath || isCriticalProtectedPath(reqPath)) {
    return null;
  }

  const reqLower = reqPath.toLowerCase();
  for (const link of managedLinks.values()) {
    if (link.enabled) continue;

    // 1. Direct /l/:slug gateway URL
    const gatewayPath = `/l/${link.slug}`.toLowerCase();
    if (reqLower === gatewayPath || reqLower === `${gatewayPath}/`) {
      return link;
    }

    // 2. Internal route or Studio project link
    if (link.kind === 'route' || link.kind === 'studio') {
      let linkPath = link.targetUrl;
      const qIdx = linkPath.indexOf('?');
      if (qIdx >= 0) linkPath = linkPath.slice(0, qIdx);
      const normTarget = normalizePathOnly(linkPath).toLowerCase();
      if (
        normTarget &&
        normTarget !== '/' &&
        (reqLower === normTarget || reqLower.startsWith(`${normTarget}/`))
      ) {
        return link;
      }
    }
  }

  return null;
}

export function listAllControllableLinks(): UnifiedAppLinkItem[] {
  const items: UnifiedAppLinkItem[] = [];
  const coveredTargets = new Set<string>();

  for (const link of listManagedAppLinks()) {
    coveredTargets.add(link.targetUrl.toLowerCase());
    coveredTargets.add(link.publicUrl.toLowerCase());
    items.push({
      id: link.id,
      source: 'managed',
      slug: link.slug,
      label: link.label,
      publicUrl: link.publicUrl,
      targetUrl: link.targetUrl,
      enabled: link.enabled,
      disabledReason: link.disabledReason,
      kindLabel:
        link.kind === 'external'
          ? 'Lien d’application (/l/...)'
          : link.kind === 'studio'
          ? 'Lien Studio Code'
          : 'Route d’application',
      updatedAt: link.updatedAt,
    });
  }

  for (const share of listShares()) {
    items.push({
      id: share.id,
      source: 'share',
      slug: share.slug,
      label: share.title,
      publicUrl: share.publicUrl,
      targetUrl: share.rawUrl,
      enabled: share.isPublic,
      disabledReason: share.isPublic
        ? undefined
        : shareDisabledReasons.get(share.id),
      kindLabel: `Partage (${share.kind})`,
      updatedAt: share.updatedAt,
    });
  }

  for (const proj of listCodeProjects()) {
    if (!coveredTargets.has(proj.zipUrl.toLowerCase())) {
      items.push({
        id: `studio-zip:${proj.id}`,
        source: 'studio',
        slug: proj.slug,
        label: `${proj.name} (Archive ZIP)`,
        publicUrl: proj.zipUrl,
        targetUrl: proj.zipUrl,
        enabled: true,
        kindLabel: 'Téléchargement Studio ZIP',
        updatedAt: proj.updatedAt,
      });
    }
    const pagesUrl = proj.githubDeployment?.pagesUrl;
    if (pagesUrl && !coveredTargets.has(pagesUrl.toLowerCase())) {
      items.push({
        id: `studio-pages:${proj.id}`,
        source: 'studio',
        slug: `${proj.slug}-pages`,
        label: `${proj.name} (GitHub Pages)`,
        publicUrl: pagesUrl,
        targetUrl: pagesUrl,
        enabled: true,
        kindLabel: 'Lien GitHub Pages',
        updatedAt: proj.githubDeployment?.deployedAt ?? proj.updatedAt,
      });
    }
  }

  return items.sort((a, b) => b.updatedAt - a.updatedAt);
}

function extractPathIfUrl(raw: string): string {
  if (/^https?:\/\//i.test(raw)) {
    try {
      const u = new URL(raw);
      return normalizePathOnly(u.pathname);
    } catch {
      return raw;
    }
  }
  return raw;
}

export interface ToggleLinkOutcome {
  ok: boolean;
  enabled?: boolean;
  affectedCount?: number;
  updatedItems?: UnifiedAppLinkItem[];
  updatedShare?: SharedResource;
  message: string;
  error?: string;
}

/**
 * Resolves any application link (managed /l/:slug, external URL, internal route,
 * Studio project ZIP/Pages link, /share/:slug resource, or bulk disabled/all)
 * and sets its active/disabled state.
 */
export function setAnyApplicationLinkState(params: {
  target: string;
  enabled: boolean;
  reason?: string;
  label?: string;
  customSlug?: string;
}): ToggleLinkOutcome {
  const rawTarget = params.target.trim();
  if (!rawTarget) {
    return {
      ok: false,
      message: 'Précisez le lien, le slug ou le nom de l’application à modifier.',
      error: 'Cible vide.',
    };
  }

  const lower = rawTarget.toLowerCase();
  const cleanReason =
    !params.enabled && params.reason?.trim()
      ? params.reason.trim().slice(0, 280)
      : undefined;

  // Bulk operation: reactivate all disabled links or toggle all controllable links
  const isBulkAllDisabled =
    lower === 'all-disabled' ||
    lower === 'tous-desactives' ||
    /^(tous\s+les\s+liens\s+d[eé]sactiv[eé]s|all\s+disabled)$/i.test(rawTarget);
  const isBulkAll =
    lower === 'all' ||
    lower === 'tous' ||
    /^(tous\s+les\s+liens|all\s+links)$/i.test(rawTarget);

  if (isBulkAllDisabled || isBulkAll) {
    const updatedItems: UnifiedAppLinkItem[] = [];
    for (const link of managedLinks.values()) {
      if (isBulkAllDisabled && link.enabled) continue;
      if (link.enabled !== params.enabled) {
        const res = patchManagedAppLink(link.id, {
          enabled: params.enabled,
          disabledReason: cleanReason,
        });
        if (res.ok) {
          updatedItems.push({
            id: res.link.id,
            source: 'managed',
            slug: res.link.slug,
            label: res.link.label,
            publicUrl: res.link.publicUrl,
            targetUrl: res.link.targetUrl,
            enabled: res.link.enabled,
            disabledReason: res.link.disabledReason,
            kindLabel: 'Lien d’application',
            updatedAt: res.link.updatedAt,
          });
        }
      }
    }
    for (const share of listShares()) {
      if (isBulkAllDisabled && share.isPublic) continue;
      if (share.isPublic !== params.enabled) {
        const res = updateSharePublicLink({
          idOrSlug: share.id,
          isPublic: params.enabled,
        });
        if (res.ok) {
          if (params.enabled) {
            shareDisabledReasons.delete(share.id);
          } else if (cleanReason) {
            shareDisabledReasons.set(share.id, cleanReason);
          }
          updatedItems.push({
            id: res.resource.id,
            source: 'share',
            slug: res.resource.slug,
            label: res.resource.title,
            publicUrl: res.resource.publicUrl,
            targetUrl: res.resource.rawUrl,
            enabled: res.resource.isPublic,
            disabledReason: res.resource.isPublic ? undefined : cleanReason,
            kindLabel: `Partage (${res.resource.kind})`,
            updatedAt: res.resource.updatedAt,
          });
        }
      }
    }
    persistLinksToDisk();
    return {
      ok: true,
      enabled: params.enabled,
      affectedCount: updatedItems.length,
      updatedItems,
      message:
        updatedItems.length > 0
          ? `${updatedItems.length} lien(s) ${params.enabled ? 'réactivé(s)' : 'désactivé(s) temporairement'}.`
          : params.enabled
          ? 'Aucun lien désactivé à réactiver.'
          : 'Tous les liens contrôlables sont déjà désactivés.',
    };
  }

  const cleanRawTarget = stripTrailingUrlPunctuation(rawTarget);
  const cleanLower = cleanRawTarget.toLowerCase();
  const comparedTarget = normalizeUrlForComparison(cleanRawTarget);
  const candidatePath = extractPathIfUrl(cleanRawTarget);
  const pathLower = candidatePath.toLowerCase();

  // 1. Exact or normalized match in Managed App Links
  const directManaged =
    findManagedAppLinkByIdOrSlug(cleanRawTarget) ||
    findManagedAppLinkByIdOrSlug(candidatePath) ||
    Array.from(managedLinks.values()).find(
      (l) =>
        normalizeUrlForComparison(l.targetUrl) === comparedTarget ||
        normalizeUrlForComparison(l.publicUrl) === comparedTarget ||
        l.targetUrl.toLowerCase() === cleanLower ||
        l.publicUrl.toLowerCase() === cleanLower ||
        l.publicUrl.toLowerCase() === pathLower
    );

  if (directManaged) {
    const patched = patchManagedAppLink(directManaged.id, {
      enabled: params.enabled,
      disabledReason: cleanReason,
      label: params.label,
    });
    if (!patched.ok) {
      return { ok: false, message: patched.error, error: patched.error };
    }
    return {
      ok: true,
      enabled: patched.link.enabled,
      affectedCount: 1,
      updatedItems: [
        {
          id: patched.link.id,
          source: 'managed',
          slug: patched.link.slug,
          label: patched.link.label,
          publicUrl: patched.link.publicUrl,
          targetUrl: patched.link.targetUrl,
          enabled: patched.link.enabled,
          disabledReason: patched.link.disabledReason,
          kindLabel: 'Lien d’application',
          updatedAt: patched.link.updatedAt,
        },
      ],
      message: `Le lien « ${patched.link.label} » (${patched.link.publicUrl}) est maintenant ${
        patched.link.enabled ? 'actif' : 'désactivé temporairement'
      }.`,
    };
  }

  // 2. Match /share/:slug or /api/shares/:id/file or share ID / title
  const normalizedShareNeedle = candidatePath
    .replace(/^\/?share\//i, '')
    .replace(/^\/?api\/shares\/([^/]+)\/file.*$/i, '$1')
    .trim();

  const directShareResource =
    findShareByIdOrSlug(rawTarget)?.resource ||
    findShareByIdOrSlug(normalizedShareNeedle)?.resource ||
    listShares().find(
      (s) =>
        s.publicUrl.toLowerCase() === lower ||
        s.rawUrl.toLowerCase() === lower ||
        s.publicUrl.toLowerCase() === pathLower
    );

  if (directShareResource) {
    const updated = updateSharePublicLink({
      idOrSlug: directShareResource.id,
      isPublic: params.enabled,
    });
    if (!updated.ok) {
      return { ok: false, message: updated.error, error: updated.error };
    }
    if (params.enabled) {
      shareDisabledReasons.delete(updated.resource.id);
    } else if (cleanReason) {
      shareDisabledReasons.set(updated.resource.id, cleanReason);
    }
    persistLinksToDisk();
    return {
      ok: true,
      enabled: updated.resource.isPublic,
      affectedCount: 1,
      updatedShare: updated.resource,
      updatedItems: [
        {
          id: updated.resource.id,
          source: 'share',
          slug: updated.resource.slug,
          label: updated.resource.title,
          publicUrl: updated.resource.publicUrl,
          targetUrl: updated.resource.rawUrl,
          enabled: updated.resource.isPublic,
          disabledReason: updated.resource.isPublic ? undefined : cleanReason,
          kindLabel: `Partage (${updated.resource.kind})`,
          updatedAt: updated.resource.updatedAt,
        },
      ],
      message: `Le lien de partage « ${updated.resource.title} » (${updated.resource.publicUrl}) est maintenant ${
        updated.resource.isPublic ? 'réactivé' : 'désactivé temporairement'
      }.`,
    };
  }

  // 3. Match Studio Code project (ID, slug, name, zipUrl, GitHub Pages URL)
  const cleanProjectNeedle = lower
    .replace(/^studio-zip:/, '')
    .replace(/^studio-pages:/, '');
  const matchedProj = listCodeProjects().find(
    (p) =>
      p.id.toLowerCase() === cleanProjectNeedle ||
      p.slug.toLowerCase() === cleanProjectNeedle ||
      p.zipUrl.toLowerCase() === lower ||
      p.zipUrl.toLowerCase() === pathLower ||
      p.githubDeployment?.pagesUrl?.toLowerCase() === lower ||
      p.name.toLowerCase().includes(cleanProjectNeedle)
  );

  if (matchedProj) {
    const isPagesTarget =
      Boolean(matchedProj.githubDeployment?.pagesUrl) &&
      (lower.startsWith('studio-pages:') ||
        matchedProj.githubDeployment?.pagesUrl?.toLowerCase() === lower ||
        lower.includes('pages'));
    const targetUrl = isPagesTarget
      ? matchedProj.githubDeployment!.pagesUrl!
      : matchedProj.zipUrl;
    const label = isPagesTarget
      ? `${matchedProj.name} (GitHub Pages)`
      : `${matchedProj.name} (Archive ZIP)`;

    const createdOrUpdated = createOrUpdateManagedAppLink({
      label: params.label || label,
      targetUrl,
      slug: params.customSlug || `${matchedProj.slug}-${isPagesTarget ? 'pages' : 'zip'}`,
      enabled: params.enabled,
      disabledReason: cleanReason,
    });
    if (!createdOrUpdated.ok) {
      return {
        ok: false,
        message: createdOrUpdated.error,
        error: createdOrUpdated.error,
      };
    }
    return {
      ok: true,
      enabled: createdOrUpdated.link.enabled,
      affectedCount: 1,
      updatedItems: [
        {
          id: createdOrUpdated.link.id,
          source: 'managed',
          slug: createdOrUpdated.link.slug,
          label: createdOrUpdated.link.label,
          publicUrl: createdOrUpdated.link.publicUrl,
          targetUrl: createdOrUpdated.link.targetUrl,
          enabled: createdOrUpdated.link.enabled,
          disabledReason: createdOrUpdated.link.disabledReason,
          kindLabel: 'Lien Studio Code',
          updatedAt: createdOrUpdated.link.updatedAt,
        },
      ],
      message: `Le lien « ${createdOrUpdated.link.label} » (${createdOrUpdated.link.publicUrl}) est maintenant ${
        createdOrUpdated.link.enabled ? 'actif' : 'désactivé temporairement'
      }.`,
    };
  }

  // 4. Fuzzy match in Managed Links or Shares by label/title/slug
  const fuzzyManaged = Array.from(managedLinks.values()).find(
    (l) =>
      l.label.toLowerCase().includes(lower) ||
      l.slug.toLowerCase().includes(lower) ||
      l.targetUrl.toLowerCase().includes(lower)
  );
  if (fuzzyManaged) {
    const patched = patchManagedAppLink(fuzzyManaged.id, {
      enabled: params.enabled,
      disabledReason: cleanReason,
    });
    if (!patched.ok) {
      return { ok: false, message: patched.error, error: patched.error };
    }
    return {
      ok: true,
      enabled: patched.link.enabled,
      affectedCount: 1,
      updatedItems: [
        {
          id: patched.link.id,
          source: 'managed',
          slug: patched.link.slug,
          label: patched.link.label,
          publicUrl: patched.link.publicUrl,
          targetUrl: patched.link.targetUrl,
          enabled: patched.link.enabled,
          disabledReason: patched.link.disabledReason,
          kindLabel: 'Lien d’application',
          updatedAt: patched.link.updatedAt,
        },
      ],
      message: `Le lien « ${patched.link.label} » (${patched.link.publicUrl}) est maintenant ${
        patched.link.enabled ? 'actif' : 'désactivé temporairement'
      }.`,
    };
  }

  const fuzzyShare = listShares().find(
    (s) =>
      s.title.toLowerCase().includes(lower) ||
      s.slug.toLowerCase().includes(lower)
  );
  if (fuzzyShare) {
    const updated = updateSharePublicLink({
      idOrSlug: fuzzyShare.id,
      isPublic: params.enabled,
    });
    if (!updated.ok) {
      return { ok: false, message: updated.error, error: updated.error };
    }
    if (params.enabled) {
      shareDisabledReasons.delete(updated.resource.id);
    } else if (cleanReason) {
      shareDisabledReasons.set(updated.resource.id, cleanReason);
    }
    persistLinksToDisk();
    return {
      ok: true,
      enabled: updated.resource.isPublic,
      affectedCount: 1,
      updatedShare: updated.resource,
      updatedItems: [
        {
          id: updated.resource.id,
          source: 'share',
          slug: updated.resource.slug,
          label: updated.resource.title,
          publicUrl: updated.resource.publicUrl,
          targetUrl: updated.resource.rawUrl,
          enabled: updated.resource.isPublic,
          disabledReason: updated.resource.isPublic ? undefined : cleanReason,
          kindLabel: `Partage (${updated.resource.kind})`,
          updatedAt: updated.resource.updatedAt,
        },
      ],
      message: `Le lien « ${updated.resource.title} » (${updated.resource.publicUrl}) est maintenant ${
        updated.resource.isPublic ? 'réactivé' : 'désactivé temporairement'
      }.`,
    };
  }

  // 5. Direct URL or internal route path provided -> register & set state immediately!
  if (cleanRawTarget.startsWith('/') || /^https?:\/\//i.test(cleanRawTarget)) {
    const created = createOrUpdateManagedAppLink({
      label: params.label,
      targetUrl: cleanRawTarget,
      slug: params.customSlug,
      enabled: params.enabled,
      disabledReason: cleanReason,
    });
    if (!created.ok) {
      return { ok: false, message: created.error, error: created.error };
    }
    return {
      ok: true,
      enabled: created.link.enabled,
      affectedCount: 1,
      updatedItems: [
        {
          id: created.link.id,
          source: 'managed',
          slug: created.link.slug,
          label: created.link.label,
          publicUrl: created.link.publicUrl,
          targetUrl: created.link.targetUrl,
          enabled: created.link.enabled,
          disabledReason: created.link.disabledReason,
          kindLabel:
            created.link.kind === 'external'
              ? 'Lien d’application (/l/...)'
              : 'Route d’application',
          updatedAt: created.link.updatedAt,
        },
      ],
      message:
        created.link.kind === 'external'
          ? `Lien externe enregistré et contrôlé sous ${created.link.publicUrl} (vers ${created.link.targetUrl}) — état : ${
              created.link.enabled ? 'actif' : 'désactivé temporairement'
            }.`
          : `La route d’application ${created.link.targetUrl} est maintenant ${
              created.link.enabled ? 'active' : 'désactivée temporairement'
            }.`,
    };
  }

  return {
    ok: false,
    message: `Aucun lien d’application correspondant à « ${rawTarget} » n’a été trouvé. Indiquez son URL complète (https://...), son chemin (/...) ou son slug.`,
    error: 'Lien introuvable.',
  };
}

const LINK_DISABLE_VERB_RE =
  /\b(d[eé]sactiv(?:e|er|ez|ons)?|coup(?:e|er|ez|ons)?|suspend(?:s|re|ez|ons)?|mets?\s+en\s+pause|bloquer?|bloque[rz]?|mets?\s+hors\s+ligne|ferme[rz]?\s+(?:ce\s+|le\s+)?lien)\b/i;

const LINK_ENABLE_VERB_RE =
  /\b(r[eé]activ(?:e|er|ez|ons)?|r[eé]tabl(?:is|ir|issez|issons)?|d[eé]bloquer?|d[eé]bloque[rz]?|remet(?:s|tre|tez)?\s+en\s+ligne|rouvr(?:e|ir|ez)|activ(?:e|er|ez|ons)?\s+(?:ce\s+|le\s+|ces\s+|les\s+|mon\s+)?lien)\b/i;

export interface PastedLinkControlIntent {
  urls: string[];
  desiredEnabled: boolean;
}

/**
 * Detects when the user pastes one or more external URLs (or /l/... / /share/... paths)
 * inside the discussion together with an instruction to disable or reactivate them.
 */
export function detectPastedLinkControlRequest(
  messageText: string
): PastedLinkControlIntent | null {
  const text = messageText.trim();
  if (!text) return null;

  const wantsEnable = LINK_ENABLE_VERB_RE.test(text);
  const wantsDisable = LINK_DISABLE_VERB_RE.test(text);
  if (!wantsEnable && !wantsDisable) return null;

  const rawMatches = [
    ...(text.match(/https?:\/\/[^\s<>"']+/gi) ?? []),
    ...(text.match(/(?:^|\s)(\/(?:l|share)\/[a-z0-9._~:/?#[\]@!$&'()*+,;=-]+)/gi) ??
      []),
  ];

  const urls: string[] = [];
  const seen = new Set<string>();
  for (const raw of rawMatches) {
    const cleaned = stripTrailingUrlPunctuation(raw);
    if (!cleaned) continue;
    const key = normalizeUrlForComparison(cleaned);
    if (!seen.has(key)) {
      seen.add(key);
      urls.push(cleaned);
    }
  }

  if (urls.length === 0) return null;

  // If both words appear (rare, e.g. "désactive ... puis réactive"), respect the last mentioned intent
  let desiredEnabled = wantsEnable && !wantsDisable;
  if (wantsEnable && wantsDisable) {
    const lastEnableIdx = text.search(
      /\b(r[eé]activ(?:e|er|ez)?|r[eé]tabl(?:is|ir|issez)?|d[eé]bloque[rz]?|remet(?:s|tre|tez)?\s+en\s+ligne)\b(?![\s\S]*\b(r[eé]activ|r[eé]tabl|d[eé]bloque|remet)\b)/i
    );
    const lastDisableIdx = text.search(
      /\b(d[eé]sactiv(?:e|er|ez)?|coup(?:e|er|ez)?|suspend(?:s|re|ez)?|mets?\s+en\s+pause|bloque[rz]?)\b(?![\s\S]*\b(d[eé]sactiv|coup|suspend|en\s+pause|bloque)\b)/i
    );
    desiredEnabled = lastEnableIdx > lastDisableIdx;
  }

  return { urls, desiredEnabled };
}
