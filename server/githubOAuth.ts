import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { CodeProject, GitHubDeploymentInfo } from '../src/types/sora.ts';
import { sanitizeProjectFilePath } from './codeStudio.ts';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_SESSIONS = 5000;
const GITHUB_SESSIONS_FILENAME = 'github-oauth-sessions.enc.json';
const GITHUB_KEY_FILENAME = 'sora-github-key.bin';

export const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
export const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
export const GITHUB_SCOPE = 'repo read:user';

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'oauth_session';

export interface GitHubUserProfile {
  login: string;
  name: string | null;
  avatarUrl: string | null;
  htmlUrl: string;
}

interface PendingStateEntry {
  nonceHash: string;
  expiresAt: number;
}

interface GitHubSessionEntry {
  accessToken: string;
  user: GitHubUserProfile;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __soraGithubPendingStates?: Map<string, PendingStateEntry>;
  __soraGithubSessions?: Map<string, GitHubSessionEntry>;
  __soraGithubSessionsLoaded?: boolean;
};

const pendingStates = (globalStore.__soraGithubPendingStates ??= new Map());
const sessions = (globalStore.__soraGithubSessions ??= new Map());

function resolveGithubDataDir(): string {
  const candidates = [
    process.env.SORA_DATA_DIR
      ? path.resolve(process.env.SORA_DATA_DIR)
      : path.resolve(process.cwd(), 'data'),
    path.join(os.tmpdir(), 'sora-data'),
  ];
  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.accessSync(dir, fs.constants.W_OK);
      return dir;
    } catch {
      // try next dir
    }
  }
  return path.resolve(process.cwd(), 'data');
}

const GITHUB_DATA_DIR = resolveGithubDataDir();
const GITHUB_SESSIONS_PATH = path.resolve(
  GITHUB_DATA_DIR,
  GITHUB_SESSIONS_FILENAME
);
const GITHUB_KEY_PATH = path.resolve(GITHUB_DATA_DIR, GITHUB_KEY_FILENAME);

function getSessionEncryptionKey(): Buffer {
  const envSecret =
    process.env['SORA_SESSION_SECRET']?.trim() ||
    process.env['GITHUB_CLIENT_SECRET']?.trim();
  if (envSecret) {
    return crypto
      .createHash('sha256')
      .update(`sora-github-session-v1:${envSecret}`, 'utf8')
      .digest();
  }
  try {
    if (fs.existsSync(GITHUB_KEY_PATH)) {
      const existing = fs.readFileSync(GITHUB_KEY_PATH);
      if (existing.length === 32) return existing;
    }
    const generated = crypto.randomBytes(32);
    fs.writeFileSync(GITHUB_KEY_PATH, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto
      .createHash('sha256')
      .update(`sora-ephemeral-${os.hostname()}-${process.cwd()}`, 'utf8')
      .digest();
  }
}

function loadSessionsFromDiskOnce(): void {
  if (globalStore.__soraGithubSessionsLoaded) return;
  globalStore.__soraGithubSessionsLoaded = true;
  try {
    if (!fs.existsSync(GITHUB_SESSIONS_PATH)) return;
    const raw = fs.readFileSync(GITHUB_SESSIONS_PATH, 'utf8');
    const parsed = JSON.parse(raw) as {
      v?: number;
      iv?: string;
      tag?: string;
      data?: string;
    };
    if (
      parsed?.v !== 1 ||
      typeof parsed.iv !== 'string' ||
      typeof parsed.tag !== 'string' ||
      typeof parsed.data !== 'string'
    ) {
      return;
    }
    const key = getSessionEncryptionKey();
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(parsed.iv, 'base64')
    );
    decipher.setAuthTag(Buffer.from(parsed.tag, 'base64'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(parsed.data, 'base64')),
      decipher.final(),
    ]).toString('utf8');
    const list = JSON.parse(decrypted) as Array<
      [string, GitHubSessionEntry]
    >;
    const now = Date.now();
    if (Array.isArray(list)) {
      for (const [sid, entry] of list) {
        if (
          typeof sid === 'string' &&
          entry &&
          typeof entry.accessToken === 'string' &&
          entry.user?.login &&
          entry.expiresAt > now
        ) {
          sessions.set(sid, entry);
        }
      }
    }
  } catch {
    // Ignore unreadable or key-rotated session store
  }
}

function persistSessionsToDisk(): void {
  try {
    const now = Date.now();
    const active: Array<[string, GitHubSessionEntry]> = [];
    for (const [sid, entry] of sessions.entries()) {
      if (entry.expiresAt > now) {
        active.push([sid, entry]);
      }
    }
    const key = getSessionEncryptionKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([
      cipher.update(JSON.stringify(active), 'utf8'),
      cipher.final(),
    ]);
    const payload = {
      v: 1,
      iv: iv.toString('base64'),
      tag: cipher.getAuthTag().toString('base64'),
      data: encrypted.toString('base64'),
    };
    fs.writeFileSync(GITHUB_SESSIONS_PATH, JSON.stringify(payload), {
      mode: 0o600,
    });
  } catch {
    // Non-fatal in read-only environments
  }
}

loadSessionsFromDiskOnce();

export function getAppUrl(): string {
  const railwayDomain = process.env['RAILWAY_PUBLIC_DOMAIN']?.trim();
  const railwayUrl = railwayDomain
    ? /^https?:\/\//i.test(railwayDomain)
      ? railwayDomain
      : `https://${railwayDomain}`
    : '';
  const raw =
    process.env['APP_URL']?.trim() ||
    process.env['RENDER_EXTERNAL_URL']?.trim() ||
    railwayUrl ||
    'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedRequestOrigin(
  originHeader: string | undefined,
  req?: { headers?: Record<string, string | string[] | undefined> }
): boolean {
  if (!originHeader || typeof originHeader !== 'string') return false;
  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(originHeader.trim());
  } catch {
    return false;
  }
  if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') {
    return false;
  }
  if (parsedOrigin.origin === getExpectedOrigin()) {
    return true;
  }
  if (!req?.headers) {
    return false;
  }
  const rawForwardedHost = req.headers['x-forwarded-host'];
  const forwardedHost = (
    Array.isArray(rawForwardedHost) ? rawForwardedHost[0] : rawForwardedHost
  )
    ?.split(',')[0]
    ?.trim()
    .toLowerCase();
  const rawHost = req.headers['host'];
  const hostHeader = (Array.isArray(rawHost) ? rawHost[0] : rawHost)
    ?.trim()
    .toLowerCase();
  const originHost = parsedOrigin.host.toLowerCase();

  const hostMatched =
    (Boolean(forwardedHost) && originHost === forwardedHost) ||
    (Boolean(hostHeader) && originHost === hostHeader);
  if (!hostMatched) {
    return false;
  }

  const rawProto = req.headers['x-forwarded-proto'];
  const forwardedProto = (
    Array.isArray(rawProto) ? rawProto[0] : rawProto
  )
    ?.split(',')[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProto && `${forwardedProto}:` !== parsedOrigin.protocol) {
    return false;
  }
  return true;
}

export function getRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppUrl()}${callbackPath}`;
}

export function getMissingGitHubEnvVars(): string[] {
  const missing: string[] = [];
  if (!process.env['GITHUB_CLIENT_ID']?.trim()) missing.push('GITHUB_CLIENT_ID');
  if (!process.env['GITHUB_CLIENT_SECRET']?.trim())
    missing.push('GITHUB_CLIENT_SECRET');
  return missing;
}

export function isGitHubOAuthConfigured(): boolean {
  return getMissingGitHubEnvVars().length === 0;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createOAuthState(): { state: string; nonce: string } {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined
): boolean {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

export function saveGitHubSession(
  sessionId: string,
  accessToken: string,
  user: GitHubUserProfile
): void {
  loadSessionsFromDiskOnce();
  const now = Date.now();
  for (const [key, entry] of sessions.entries()) {
    if (entry.expiresAt <= now) sessions.delete(key);
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (!oldestKey) break;
    sessions.delete(oldestKey);
  }
  sessions.set(sessionId, {
    accessToken,
    user,
    expiresAt: now + SESSION_TTL_MS,
  });
  persistSessionsToDisk();
}

export function getGitHubSession(
  sessionId: string | undefined
): GitHubSessionEntry | null {
  loadSessionsFromDiskOnce();
  if (!sessionId) return null;
  const entry = sessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    persistSessionsToDisk();
    return null;
  }
  return entry;
}

export function deleteGitHubSession(sessionId: string | undefined): void {
  loadSessionsFromDiskOnce();
  if (sessionId) {
    sessions.delete(sessionId);
    persistSessionsToDisk();
  }
}

export function renderOAuthCallbackHtml(
  success: boolean,
  errorMessage?: string,
  githubSessionId?: string
): string {
  const payload = success
    ? {
        type: 'OAUTH_AUTH_SUCCESS',
        githubSessionId: githubSessionId || undefined,
      }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Connexion GitHub réussie. Cette fenêtre va se fermer automatiquement.'
    : 'La connexion GitHub a échoué. Vous pouvez fermer cette fenêtre et réessayer.';

  return `<!doctype html>
<html lang="fr">
  <head><meta charset="utf-8" /><title>Connexion GitHub · Sora</title></head>
  <body style="font-family:system-ui,-apple-system,sans-serif;padding:24px;color:#18181b;background:#f6f6f3;">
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

async function githubApiFetch<T = unknown>(
  accessToken: string,
  apiPath: string,
  init: RequestInit = {}
): Promise<{ status: number; ok: boolean; data: T }> {
  const res = await fetch(`https://api.github.com${apiPath}`, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${accessToken}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'sora-studio-app',
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  let data: unknown = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text };
  }
  return { status: res.status, ok: res.ok, data: data as T };
}

export async function fetchGitHubUserProfile(
  accessToken: string
): Promise<GitHubUserProfile> {
  const resp = await githubApiFetch<{
    login?: string;
    name?: string | null;
    avatar_url?: string | null;
    html_url?: string;
    message?: string;
  }>(accessToken, '/user');

  if (!resp.ok || !resp.data.login) {
    throw new Error(
      resp.data.message || 'Impossible de récupérer le profil GitHub.'
    );
  }

  return {
    login: resp.data.login,
    name: resp.data.name ?? null,
    avatarUrl: resp.data.avatar_url ?? null,
    htmlUrl: resp.data.html_url || `https://github.com/${resp.data.login}`,
  };
}

const REPO_NAME_RE = /^[a-zA-Z0-9._-]{1,100}$/;
const BRANCH_NAME_RE = /^[a-zA-Z0-9._/-]{1,64}$/;

export async function deployProjectToGitHub(options: {
  accessToken: string;
  owner: string;
  project: CodeProject;
  repoName: string;
  description?: string;
  isPrivate: boolean;
  branch?: string;
  commitMessage?: string;
  includePrototypes?: boolean;
  enablePages?: boolean;
}): Promise<GitHubDeploymentInfo> {
  const {
    accessToken,
    owner,
    project,
    repoName,
    description,
    isPrivate,
    includePrototypes = true,
    enablePages = false,
  } = options;
  const branch = (options.branch || 'main').trim();
  const commitMessage =
    options.commitMessage?.trim() ||
    `feat: initial deployment of ${project.name} by Sora Studio`;

  if (!REPO_NAME_RE.test(repoName)) {
    throw new Error(
      'Nom de dépôt GitHub invalide (utilisez uniquement lettres, chiffres, tirets, points ou underscores).'
    );
  }
  if (
    !BRANCH_NAME_RE.test(branch) ||
    branch.includes('..') ||
    branch.startsWith('/') ||
    branch.endsWith('/')
  ) {
    throw new Error('Nom de branche Git invalide.');
  }

  const encodedOwner = encodeURIComponent(owner);
  const encodedRepo = encodeURIComponent(repoName);

  // 1. Check if repository exists; create it if missing
  let repoCheck = await githubApiFetch<{
    html_url?: string;
    default_branch?: string;
    private?: boolean;
    message?: string;
  }>(accessToken, `/repos/${encodedOwner}/${encodedRepo}`);

  let targetBranch = branch;
  let repoHtmlUrl = `https://github.com/${owner}/${repoName}`;
  let actualPrivate = isPrivate;

  if (repoCheck.status === 404) {
    const created = await githubApiFetch<{
      html_url?: string;
      default_branch?: string;
      private?: boolean;
      message?: string;
    }>(accessToken, '/user/repos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: repoName,
        description: (description || project.description || '').slice(0, 300),
        private: isPrivate,
        auto_init: true,
      }),
    });

    if (!created.ok) {
      throw new Error(
        created.data.message ||
          `Impossible de créer le dépôt GitHub (${created.status}).`
      );
    }
    repoHtmlUrl = created.data.html_url || repoHtmlUrl;
    targetBranch = created.data.default_branch || targetBranch;
    actualPrivate = Boolean(created.data.private);

    // Brief wait so GitHub finishes initializing the initial commit ref
    await new Promise((r) => setTimeout(r, 900));
  } else if (!repoCheck.ok) {
    throw new Error(
      repoCheck.data.message ||
        `Impossible d’accéder au dépôt GitHub (${repoCheck.status}).`
    );
  } else {
    repoHtmlUrl = repoCheck.data.html_url || repoHtmlUrl;
    actualPrivate = Boolean(repoCheck.data.private);
  }

  // 2. Collect all safe project files + optional prototype captures
  const filesToPush: Array<{ path: string; content: string }> = [];
  const seen = new Set<string>();

  for (const file of project.files) {
    const safePath = sanitizeProjectFilePath(file.path);
    if (!safePath || seen.has(safePath)) continue;
    seen.add(safePath);
    filesToPush.push({ path: safePath, content: file.content });
  }

  if (includePrototypes && Array.isArray(project.prototypes)) {
    for (const screen of project.prototypes) {
      const safeName = sanitizeProjectFilePath(`prototypes/${screen.fileName}`);
      if (!safeName || seen.has(safeName)) continue;
      seen.add(safeName);
      filesToPush.push({ path: safeName, content: screen.svgContent });
    }
  }

  if (filesToPush.length === 0) {
    throw new Error('Aucun fichier à déployer sur GitHub.');
  }

  // 3. Get current branch reference (or initialize empty repo if unborn HEAD)
  let refResp = await githubApiFetch<{
    object?: { sha?: string };
    message?: string;
  }>(
    accessToken,
    `/repos/${encodedOwner}/${encodedRepo}/git/ref/heads/${encodeURIComponent(
      targetBranch
    )}`
  );

  if (refResp.status === 404 || refResp.status === 409) {
    // Bootstrap empty repository with README.md
    const readme =
      filesToPush.find((f) => f.path.toLowerCase() === 'readme.md')?.content ||
      `# ${project.name}\n\n${project.description}\n`;
    const initResp = await githubApiFetch<{ message?: string }>(
      accessToken,
      `/repos/${encodedOwner}/${encodedRepo}/contents/README.md`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: 'chore: initialize repository',
          content: Buffer.from(readme, 'utf8').toString('base64'),
          branch: targetBranch,
        }),
      }
    );
    if (!initResp.ok && initResp.status !== 422) {
      throw new Error(
        initResp.data.message || 'Impossible d’initialiser la branche GitHub.'
      );
    }
    await new Promise((r) => setTimeout(r, 600));
    refResp = await githubApiFetch<{
      object?: { sha?: string };
      message?: string;
    }>(
      accessToken,
      `/repos/${encodedOwner}/${encodedRepo}/git/ref/heads/${encodeURIComponent(
        targetBranch
      )}`
    );
  }

  const headCommitSha = refResp.data.object?.sha;
  if (!refResp.ok || !headCommitSha) {
    throw new Error(
      refResp.data.message ||
        `Branche « ${targetBranch} » introuvable sur le dépôt GitHub.`
    );
  }

  const commitResp = await githubApiFetch<{
    tree?: { sha?: string };
    message?: string;
  }>(
    accessToken,
    `/repos/${encodedOwner}/${encodedRepo}/git/commits/${headCommitSha}`
  );
  const baseTreeSha = commitResp.data.tree?.sha;
  if (!commitResp.ok || !baseTreeSha) {
    throw new Error('Impossible de lire l’arborescence Git actuelle.');
  }

  // 4. Create Git blobs in small batches
  const treeEntries: Array<{
    path: string;
    mode: '100644';
    type: 'blob';
    sha: string;
  }> = [];

  const BATCH_SIZE = 5;
  for (let i = 0; i < filesToPush.length; i += BATCH_SIZE) {
    const batch = filesToPush.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async (f) => {
        const blobResp = await githubApiFetch<{ sha?: string; message?: string }>(
          accessToken,
          `/repos/${encodedOwner}/${encodedRepo}/git/blobs`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              content: Buffer.from(f.content, 'utf8').toString('base64'),
              encoding: 'base64',
            }),
          }
        );
        if (!blobResp.ok || !blobResp.data.sha) {
          throw new Error(
            blobResp.data.message || `Échec d’envoi du fichier ${f.path}.`
          );
        }
        return {
          path: f.path,
          mode: '100644' as const,
          type: 'blob' as const,
          sha: blobResp.data.sha,
        };
      })
    );
    treeEntries.push(...results);
  }

  // 5. Create new tree & commit & fast-forward branch ref
  const treeResp = await githubApiFetch<{ sha?: string; message?: string }>(
    accessToken,
    `/repos/${encodedOwner}/${encodedRepo}/git/trees`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        base_tree: baseTreeSha,
        tree: treeEntries,
      }),
    }
  );
  if (!treeResp.ok || !treeResp.data.sha) {
    throw new Error(
      treeResp.data.message || 'Impossible de créer le tree Git sur GitHub.'
    );
  }

  const newCommitResp = await githubApiFetch<{ sha?: string; message?: string }>(
    accessToken,
    `/repos/${encodedOwner}/${encodedRepo}/git/commits`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: commitMessage,
        tree: treeResp.data.sha,
        parents: [headCommitSha],
      }),
    }
  );
  if (!newCommitResp.ok || !newCommitResp.data.sha) {
    throw new Error(
      newCommitResp.data.message || 'Impossible de créer le commit Git.'
    );
  }

  const updateRefResp = await githubApiFetch<{ message?: string }>(
    accessToken,
    `/repos/${encodedOwner}/${encodedRepo}/git/refs/heads/${encodeURIComponent(
      targetBranch
    )}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sha: newCommitResp.data.sha,
        force: false,
      }),
    }
  );
  if (!updateRefResp.ok) {
    throw new Error(
      updateRefResp.data.message || 'Impossible de mettre à jour la branche.'
    );
  }

  // 6. Optional GitHub Pages activation for web projects with root index.html
  let pagesUrl: string | undefined;
  const hasRootIndex = filesToPush.some(
    (f) => f.path.toLowerCase() === 'index.html'
  );
  if (enablePages && hasRootIndex && !actualPrivate) {
    const pagesResp = await githubApiFetch<{ html_url?: string }>(
      accessToken,
      `/repos/${encodedOwner}/${encodedRepo}/pages`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: { branch: targetBranch, path: '/' },
        }),
      }
    );
    if (pagesResp.ok && pagesResp.data.html_url) {
      pagesUrl = pagesResp.data.html_url;
    } else if (pagesResp.status === 409) {
      pagesUrl = `https://${owner.toLowerCase()}.github.io/${repoName}/`;
    }
  }

  return {
    owner,
    repoName,
    repoUrl: repoHtmlUrl,
    branch: targetBranch,
    commitSha: newCommitResp.data.sha,
    isPrivate: actualPrivate,
    pagesUrl,
    deployedAt: Date.now(),
  };
}
