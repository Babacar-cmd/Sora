import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import type { CodeProject, GitHubRepoSummary } from '../src/types/sora.ts';
import {
  MAX_FILE_BYTES,
  MAX_FILES_PER_PROJECT,
  createClonedCodeProject,
  getCodeProjectById,
  listCodeProjects,
  sanitizeProjectFilePath,
} from './codeStudio.ts';
import {
  assertPublicDnsResolution,
  normalizeAndValidateDomain,
} from './osintTools.ts';
import { findShareByIdOrSlug, readShareFileBuffer } from './shareStore.ts';

const MAX_REMOTE_ZIP_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_TOTAL_TEXT_BYTES = 8 * 1024 * 1024; // 8 MB total source text
const MAX_WALK_DEPTH = 10;

const EXCLUDED_DIR_NAMES = new Set([
  '.git',
  'node_modules',
  'dist',
  'build',
  '.next',
  '.nuxt',
  '.svelte-kit',
  '.cache',
  'coverage',
  '__pycache__',
  '.venv',
  'venv',
  '.idea',
  '.vscode',
  'target',
  'vendor',
  '.turbo',
  '.parcel-cache',
]);

const BINARY_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.ico',
  '.bmp',
  '.tiff',
  '.mp4',
  '.webm',
  '.mov',
  '.avi',
  '.mp3',
  '.wav',
  '.ogg',
  '.pdf',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
  '.xls',
  '.xlsx',
  '.zip',
  '.tar',
  '.gz',
  '.7z',
  '.rar',
  '.woff',
  '.woff2',
  '.ttf',
  '.eot',
  '.otf',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.bin',
  '.jar',
  '.class',
  '.pyc',
  '.pyo',
  '.sqlite',
  '.db',
]);

const SENSITIVE_FILENAMES = new Set([
  '.npmrc',
  '.netrc',
  '.pypirc',
  '.htpasswd',
  'sora-access-lock.json',
  'external-exchanges.json',
  'github-oauth-sessions.enc.json',
  'sora-github-key.bin',
  'id_rsa',
  'id_ed25519',
  'id_ecdsa',
  'id_dsa',
  'credentials.json',
  'secrets.json',
]);

const SENSITIVE_PATTERNS = [
  /^\.env(\..+)?$/i,
  /\.(pem|key|p12|pfx|jks|keystore)$/i,
  /^id_(rsa|ed25519|ecdsa|dsa)(\.pub)?$/i,
  /firebase-adminsdk.*\.json$/i,
  /service[-_]?account.*\.json$/i,
];

function isAllowedEnvTemplate(baseName: string): boolean {
  const lower = baseName.toLowerCase();
  return (
    lower === '.env.example' ||
    lower === '.env.sample' ||
    lower === '.env.template'
  );
}

export function isExcludedOrSensitivePath(
  relativePath: string,
  options?: { blockTopLevelDataDir?: boolean }
): boolean {
  const clean = sanitizeProjectFilePath(relativePath);
  if (!clean) return true;

  const segments = clean.split('/');
  if (
    options?.blockTopLevelDataDir &&
    segments[0]?.toLowerCase() === 'data'
  ) {
    return true;
  }

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    const lower = seg.toLowerCase();
    if (i < segments.length - 1 && EXCLUDED_DIR_NAMES.has(lower)) {
      return true;
    }
    if (i === segments.length - 1 && EXCLUDED_DIR_NAMES.has(lower)) {
      return true;
    }
  }

  const baseName = segments[segments.length - 1];
  const lowerBase = baseName.toLowerCase();

  if (lowerBase === '.ds_store' || lowerBase === 'thumbs.db') return true;
  if (isAllowedEnvTemplate(lowerBase)) return false;
  if (SENSITIVE_FILENAMES.has(lowerBase)) return true;
  if (SENSITIVE_PATTERNS.some((re) => re.test(lowerBase))) return true;

  const ext = path.extname(lowerBase);
  if (ext && BINARY_EXTENSIONS.has(ext)) return true;

  return false;
}

function isReadableTextBuffer(buf: Buffer): boolean {
  if (buf.length > MAX_FILE_BYTES) return false;
  const sampleLen = Math.min(buf.length, 4096);
  for (let i = 0; i < sampleLen; i++) {
    if (buf[i] === 0) return false; // NUL byte -> binary
  }
  return true;
}

function normalizeCloneTargetName(
  customName: string | undefined,
  fallback: string
): string {
  const trimmed = customName?.trim();
  if (trimmed && trimmed.length >= 2) return trimmed.slice(0, 80);
  return fallback.slice(0, 80) || 'Projet cloné';
}

function resolveAllowedCloneRoots(): string[] {
  const roots: string[] = [];
  const configured = process.env.SORA_CLONE_ROOT?.trim();
  if (configured) {
    for (const part of configured.split(path.delimiter)) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      try {
        roots.push(fs.realpathSync(path.resolve(trimmed)));
      } catch {
        // Ignore nonexistent custom root
      }
    }
  }
  try {
    roots.push(fs.realpathSync(path.resolve(process.cwd())));
  } catch {
    // ignore
  }
  return Array.from(new Set(roots));
}

function isPathInsideRoot(candidateReal: string, rootReal: string): boolean {
  return (
    candidateReal === rootReal ||
    candidateReal.startsWith(rootReal + path.sep)
  );
}

function looksLikeUserPersonalMachinePath(raw: string): boolean {
  const trimmed = raw.trim();
  if (/^[a-zA-Z]:[\\/]/.test(trimmed)) return true;
  if (/^~[\\/]/.test(trimmed)) return true;
  if (/^(\/Users\/|\/home\/|\/Volumes\/)/i.test(trimmed)) return true;
  return false;
}

function stripCommonZipRootPrefix(paths: string[]): string {
  if (paths.length === 0) return '';
  const firstSegs = paths.map((p) => p.split('/')[0]).filter(Boolean);
  if (firstSegs.length !== paths.length) return '';
  const candidate = firstSegs[0];
  if (
    firstSegs.every((seg) => seg === candidate) &&
    paths.some((p) => p.includes('/'))
  ) {
    return `${candidate}/`;
  }
  return '';
}

async function extractTextFilesFromZipBuffer(
  zipBuffer: Buffer,
  subpathFilter?: string
): Promise<{
  files: Array<{ path: string; content: string }>;
  skippedCount: number;
}> {
  if (zipBuffer.length > MAX_REMOTE_ZIP_BYTES) {
    throw new Error('L’archive dépasse la taille maximale autorisée (25 Mo).');
  }

  const zip = await JSZip.loadAsync(zipBuffer);
  const allEntryNames = Object.keys(zip.files).filter((name) => {
    const entry = zip.files[name];
    return entry && !entry.dir;
  });

  const cleanEntries: string[] = [];
  for (const name of allEntryNames) {
    const safe = sanitizeProjectFilePath(name);
    if (safe) cleanEntries.push(safe);
  }

  const commonPrefix = stripCommonZipRootPrefix(cleanEntries);
  const normalizedSubpath = subpathFilter
    ? sanitizeProjectFilePath(subpathFilter)?.replace(/\/+$/, '') || ''
    : '';

  const collected: Array<{ path: string; content: string }> = [];
  let totalTextBytes = 0;
  let skippedCount = 0;

  for (const rawName of allEntryNames) {
    const safeFull = sanitizeProjectFilePath(rawName);
    if (!safeFull) {
      skippedCount++;
      continue;
    }

    let relPath = commonPrefix && safeFull.startsWith(commonPrefix)
      ? safeFull.slice(commonPrefix.length)
      : safeFull;
    relPath = relPath.replace(/^\/+/, '');
    if (!relPath) continue;

    if (normalizedSubpath) {
      if (
        relPath !== normalizedSubpath &&
        !relPath.startsWith(normalizedSubpath + '/')
      ) {
        continue;
      }
      if (relPath.startsWith(normalizedSubpath + '/')) {
        relPath = relPath.slice(normalizedSubpath.length + 1);
      } else {
        relPath = path.basename(relPath);
      }
    }

    if (isExcludedOrSensitivePath(relPath)) {
      skippedCount++;
      continue;
    }

    if (collected.length >= MAX_FILES_PER_PROJECT) {
      skippedCount++;
      continue;
    }

    const entry = zip.files[rawName];
    if (!entry) continue;

    const buf = await entry.async('nodebuffer');
    if (!isReadableTextBuffer(buf)) {
      skippedCount++;
      continue;
    }

    if (totalTextBytes + buf.length > MAX_TOTAL_TEXT_BYTES) {
      skippedCount++;
      continue;
    }

    totalTextBytes += buf.length;
    collected.push({
      path: relPath,
      content: buf.toString('utf8'),
    });
  }

  return { files: collected, skippedCount };
}

interface ParsedGitHubTarget {
  owner: string;
  repo: string;
  ref?: string;
  subpath?: string;
  displayPath: string;
}

const GH_SEGMENT_RE = /^[a-zA-Z0-9._-]{1,100}$/;

function parseGitHubTarget(rawInput: string): ParsedGitHubTarget | null {
  const trimmed = rawInput.trim().replace(/\/+$/, '');
  if (!trimmed) return null;

  // git@github.com:owner/repo.git
  const sshMatch = trimmed.match(
    /^git@github\.com:([a-zA-Z0-9._-]+)\/([a-zA-Z0-9._-]+?)(?:\.git)?$/i
  );
  if (sshMatch) {
    return {
      owner: sshMatch[1],
      repo: sshMatch[2],
      displayPath: `https://github.com/${sshMatch[1]}/${sshMatch[2]}`,
    };
  }

  // https://github.com/owner/repo[/tree/ref/subpath] or github.com/owner/repo
  let normalizedUrl = trimmed;
  if (/^github\.com\//i.test(normalizedUrl)) {
    normalizedUrl = `https://${normalizedUrl}`;
  }

  if (/^https?:\/\/(www\.)?github\.com\//i.test(normalizedUrl)) {
    try {
      const parsed = new URL(normalizedUrl);
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts.length < 2) return null;
      const owner = parts[0];
      const repo = parts[1].replace(/\.git$/i, '');
      if (!GH_SEGMENT_RE.test(owner) || !GH_SEGMENT_RE.test(repo)) return null;

      if (parts.length >= 4 && (parts[2] === 'tree' || parts[2] === 'blob')) {
        const ref = parts[3];
        const subpath = parts.slice(4).join('/');
        return {
          owner,
          repo,
          ref,
          subpath: subpath || undefined,
          displayPath: `https://github.com/${owner}/${repo}/tree/${ref}${
            subpath ? `/${subpath}` : ''
          }`,
        };
      }

      return {
        owner,
        repo,
        displayPath: `https://github.com/${owner}/${repo}`,
      };
    } catch {
      return null;
    }
  }

  // Shorthand owner/repo[/subpath] (only valid GitHub owner/repo syntax)
  if (
    !trimmed.startsWith('.') &&
    !trimmed.startsWith('/') &&
    !trimmed.includes('\\') &&
    !trimmed.includes(':')
  ) {
    const parts = trimmed.split('/').filter(Boolean);
    if (
      parts.length >= 2 &&
      GH_SEGMENT_RE.test(parts[0]) &&
      GH_SEGMENT_RE.test(parts[1]) &&
      !parts[0].includes('.') // avoid mistaking files like src/index.ts unless valid owner
    ) {
      const owner = parts[0];
      const repo = parts[1].replace(/\.git$/i, '');
      const subpath = parts.slice(2).join('/');
      return {
        owner,
        repo,
        subpath: subpath || undefined,
        displayPath: `https://github.com/${owner}/${repo}${
          subpath ? `/tree/main/${subpath}` : ''
        }`,
      };
    }
  }

  return null;
}

async function fetchSafeWithPublicRedirects(
  initialUrl: string,
  headers: Record<string, string>,
  githubToken?: string
): Promise<Response> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop < 4; hop++) {
    const parsed = new URL(currentUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Seules les URL HTTP/HTTPS publiques sont autorisées.');
    }
    const cleanHost = normalizeAndValidateDomain(parsed.hostname);
    await assertPublicDnsResolution(cleanHost);

    const isGitHubApiHost = parsed.hostname === 'api.github.com';
    const requestHeaders: Record<string, string> = isGitHubApiHost
      ? {
          'User-Agent': 'sora-studio-cloner',
          ...headers,
        }
      : {
          'User-Agent': 'sora-studio-cloner',
          Accept:
            hop === 0 && headers.Accept
              ? headers.Accept
              : 'application/zip, application/octet-stream, */*',
        };
    if (githubToken && isGitHubApiHost) {
      requestHeaders.Authorization = `Bearer ${githubToken}`;
    }

    const res = await fetch(parsed.toString(), {
      method: 'GET',
      headers: requestHeaders,
      redirect: 'manual',
      signal: AbortSignal.timeout(20000),
    });

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) {
        throw new Error('Redirection distante invalide.');
      }
      currentUrl = new URL(loc, parsed).toString();
      continue;
    }

    return res;
  }

  throw new Error('Trop de redirections lors du téléchargement.');
}

async function readBoundedResponseBuffer(res: Response): Promise<Buffer> {
  const contentLength = Number(res.headers.get('content-length') || '0');
  if (contentLength > MAX_REMOTE_ZIP_BYTES) {
    throw new Error('L’archive distante dépasse la limite de 25 Mo.');
  }

  const reader = res.body?.getReader();
  if (!reader) {
    const ab = await res.arrayBuffer();
    if (ab.byteLength > MAX_REMOTE_ZIP_BYTES) {
      throw new Error('L’archive distante dépasse la limite de 25 Mo.');
    }
    return Buffer.from(ab);
  }

  const chunks: Buffer[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > MAX_REMOTE_ZIP_BYTES) {
        await reader.cancel().catch(() => {});
        throw new Error('L’archive distante dépasse la limite de 25 Mo.');
      }
      chunks.push(Buffer.from(value));
    }
  }
  return Buffer.concat(chunks);
}

async function downloadGitHubArchiveViaCodeload(
  target: ParsedGitHubTarget
): Promise<{
  zipBuffer: Buffer | null;
  refUsed: string;
  lastStatus: number;
}> {
  const ownerEnc = encodeURIComponent(target.owner);
  const repoEnc = encodeURIComponent(target.repo);

  const candidates: Array<{ url: string; refLabel: string }> = target.ref
    ? [
        {
          url: `https://codeload.github.com/${ownerEnc}/${repoEnc}/zip/refs/heads/${encodeURIComponent(
            target.ref
          )}`,
          refLabel: target.ref,
        },
        {
          url: `https://codeload.github.com/${ownerEnc}/${repoEnc}/zip/${encodeURIComponent(
            target.ref
          )}`,
          refLabel: target.ref,
        },
      ]
    : [
        {
          url: `https://codeload.github.com/${ownerEnc}/${repoEnc}/zip/HEAD`,
          refLabel: 'HEAD',
        },
        {
          url: `https://codeload.github.com/${ownerEnc}/${repoEnc}/zip/refs/heads/main`,
          refLabel: 'main',
        },
        {
          url: `https://codeload.github.com/${ownerEnc}/${repoEnc}/zip/refs/heads/master`,
          refLabel: 'master',
        },
      ];

  let lastStatus = 404;
  for (const candidate of candidates) {
    try {
      const res = await fetchSafeWithPublicRedirects(candidate.url, {
        Accept: 'application/zip, application/octet-stream, */*',
      });
      if (res.ok) {
        const zipBuffer = await readBoundedResponseBuffer(res);
        return { zipBuffer, refUsed: candidate.refLabel, lastStatus: res.status };
      }
      lastStatus = res.status;
    } catch {
      // Try next archive URL candidate
    }
  }

  return { zipBuffer: null, refUsed: target.ref || 'main', lastStatus };
}

function encodeGitRefPath(ref: string): string {
  return ref
    .split('/')
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function parseGitHubSsoUrl(headerValue: string | null): string | null {
  if (!headerValue) return null;
  const match = headerValue.match(/url=([^\s;]+)/i);
  return match?.[1] || null;
}

async function cloneViaGitHubGitTreesApi(options: {
  owner: string;
  repo: string;
  ref: string;
  subpath?: string;
  githubToken: string;
}): Promise<{
  files: Array<{ path: string; content: string }>;
  skippedCount: number;
} | null> {
  const ownerEnc = encodeURIComponent(options.owner);
  const repoEnc = encodeURIComponent(options.repo);
  const refPath = encodeGitRefPath(options.ref || 'HEAD');
  const treeUrl = `https://api.github.com/repos/${ownerEnc}/${repoEnc}/git/trees/${refPath}?recursive=1`;

  const treeRes = await fetchSafeWithPublicRedirects(
    treeUrl,
    {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    options.githubToken
  );

  if (!treeRes.ok) {
    return null;
  }

  const treeData = (await treeRes.json().catch(() => ({}))) as {
    tree?: Array<{
      path?: string;
      type?: string;
      sha?: string;
      size?: number;
    }>;
  };

  if (!Array.isArray(treeData.tree) || treeData.tree.length === 0) {
    return null;
  }

  const normalizedSubpath = options.subpath
    ? sanitizeProjectFilePath(options.subpath)?.replace(/\/+$/, '') || ''
    : '';

  const candidates: Array<{ relPath: string; sha: string }> = [];
  let skippedCount = 0;

  for (const item of treeData.tree) {
    if (item.type !== 'blob' || !item.path || !item.sha) continue;
    const cleanFull = sanitizeProjectFilePath(item.path);
    if (!cleanFull) {
      skippedCount++;
      continue;
    }

    let relPath = cleanFull;
    if (normalizedSubpath) {
      if (
        cleanFull !== normalizedSubpath &&
        !cleanFull.startsWith(normalizedSubpath + '/')
      ) {
        continue;
      }
      relPath = cleanFull.startsWith(normalizedSubpath + '/')
        ? cleanFull.slice(normalizedSubpath.length + 1)
        : path.basename(cleanFull);
    }

    if (!relPath || isExcludedOrSensitivePath(relPath)) {
      skippedCount++;
      continue;
    }

    if (typeof item.size === 'number' && item.size > MAX_FILE_BYTES) {
      skippedCount++;
      continue;
    }

    if (candidates.length >= MAX_FILES_PER_PROJECT) {
      skippedCount++;
      continue;
    }

    candidates.push({ relPath, sha: item.sha });
  }

  if (candidates.length === 0) {
    return null;
  }

  const files: Array<{ path: string; content: string }> = [];
  let totalBytes = 0;
  const BATCH = 6;

  for (let i = 0; i < candidates.length; i += BATCH) {
    const batch = candidates.slice(i, i + BATCH);
    const settled = await Promise.allSettled(
      batch.map(async (entry) => {
        const blobUrl = `https://api.github.com/repos/${ownerEnc}/${repoEnc}/git/blobs/${encodeURIComponent(
          entry.sha
        )}`;
        const blobRes = await fetchSafeWithPublicRedirects(
          blobUrl,
          {
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
          },
          options.githubToken
        );
        if (!blobRes.ok) {
          throw new Error(`HTTP ${blobRes.status}`);
        }
        const blobJson = (await blobRes.json()) as {
          content?: string;
          encoding?: string;
        };
        if (typeof blobJson.content !== 'string') {
          throw new Error('Contenu absent');
        }
        const buf =
          blobJson.encoding === 'base64'
            ? Buffer.from(blobJson.content.replace(/\s+/g, ''), 'base64')
            : Buffer.from(blobJson.content, 'utf8');
        return { relPath: entry.relPath, buf };
      })
    );

    for (const outcome of settled) {
      if (outcome.status !== 'fulfilled') {
        skippedCount++;
        continue;
      }
      const { relPath, buf } = outcome.value;
      if (
        !isReadableTextBuffer(buf) ||
        totalBytes + buf.length > MAX_TOTAL_TEXT_BYTES
      ) {
        skippedCount++;
        continue;
      }
      totalBytes += buf.length;
      files.push({ path: relPath, content: buf.toString('utf8') });
    }
  }

  if (files.length === 0) {
    return null;
  }

  return { files, skippedCount };
}

async function cloneFromGitHubTarget(
  target: ParsedGitHubTarget,
  options: {
    customName?: string;
    githubToken?: string;
  }
): Promise<{ project: CodeProject; skippedCount: number }> {
  const effectiveToken =
    options.githubToken?.trim() ||
    process.env['GITHUB_TOKEN']?.trim() ||
    process.env['GH_TOKEN']?.trim() ||
    undefined;

  let zipBuffer: Buffer | null = null;
  let treeFallbackFiles: Array<{ path: string; content: string }> | null = null;
  let treeFallbackSkipped = 0;
  let resolvedOwner = target.owner;
  let resolvedRepo = target.repo;
  let ref = target.ref || 'main';
  let repoDisplayName = target.repo;
  let repoDescription: string | null = null;
  let lastStatus = 404;
  let lastApiMessage = '';
  let ssoUrl: string | null = null;
  let oauthScopes: string | null = null;

  // 1. If user has an authenticated GitHub token, query GitHub API first (supports private repos + higher quota)
  if (effectiveToken) {
    const fetchRepoMeta = async (ownerName: string, repoName: string) =>
      fetchSafeWithPublicRedirects(
        `https://api.github.com/repos/${encodeURIComponent(
          ownerName
        )}/${encodeURIComponent(repoName)}`,
        {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        effectiveToken
      );

    let metaRes = await fetchRepoMeta(resolvedOwner, resolvedRepo);

    // If 404 with an authenticated token, check /user/repos in case owner/repo capitalization or ownership differs
    if (metaRes.status === 404) {
      try {
        const myReposRes = await fetchSafeWithPublicRedirects(
          'https://api.github.com/user/repos?affiliation=owner,collaborator,organization_member&sort=updated&per_page=100',
          {
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
          },
          effectiveToken
        );
        if (myReposRes.ok) {
          const items = (await myReposRes.json().catch(() => [])) as GitHubApiRepoItem[];
          const exactFullNeedle = `${resolvedOwner}/${resolvedRepo}`.toLowerCase();
          const matched =
            items.find(
              (r) => (r.full_name || '').toLowerCase() === exactFullNeedle
            ) ||
            items.find(
              (r) => (r.name || '').toLowerCase() === resolvedRepo.toLowerCase()
            );
          if (matched?.full_name && matched.full_name.includes('/')) {
            const [mOwner, mRepo] = matched.full_name.split('/');
            if (mOwner && mRepo) {
              resolvedOwner = mOwner;
              resolvedRepo = mRepo;
              metaRes = await fetchRepoMeta(resolvedOwner, resolvedRepo);
            }
          }
        }
      } catch {
        // Ignore lookup fallback error
      }
    }

    lastStatus = metaRes.status;
    ssoUrl = parseGitHubSsoUrl(metaRes.headers.get('x-github-sso')) || ssoUrl;
    oauthScopes = metaRes.headers.get('x-oauth-scopes') ?? oauthScopes;

    if (metaRes.ok) {
      const repoMeta = (await metaRes.json().catch(() => ({}))) as {
        name?: string;
        description?: string | null;
        default_branch?: string;
      };
      repoDisplayName = repoMeta.name || resolvedRepo;
      repoDescription = repoMeta.description ?? null;
      ref = target.ref || repoMeta.default_branch || 'main';

      const zipUrl = `https://api.github.com/repos/${encodeURIComponent(
        resolvedOwner
      )}/${encodeURIComponent(resolvedRepo)}/zipball/${encodeGitRefPath(ref)}`;

      const zipRes = await fetchSafeWithPublicRedirects(
        zipUrl,
        {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        effectiveToken
      );
      lastStatus = zipRes.status;
      ssoUrl = parseGitHubSsoUrl(zipRes.headers.get('x-github-sso')) || ssoUrl;

      if (zipRes.ok) {
        zipBuffer = await readBoundedResponseBuffer(zipRes);
      } else {
        const errBody = (await zipRes.json().catch(() => ({}))) as {
          message?: string;
        };
        if (errBody?.message) lastApiMessage = errBody.message;

        // Authenticated fallback via GitHub Git Trees & Blobs API (does not rely on codeload.github.com redirects)
        const treeResult = await cloneViaGitHubGitTreesApi({
          owner: resolvedOwner,
          repo: resolvedRepo,
          ref,
          subpath: target.subpath,
          githubToken: effectiveToken,
        }).catch(() => null);
        if (treeResult && treeResult.files.length > 0) {
          treeFallbackFiles = treeResult.files;
          treeFallbackSkipped = treeResult.skippedCount;
        }
      }
    } else {
      const errBody = (await metaRes.json().catch(() => ({}))) as {
        message?: string;
      };
      if (errBody?.message) lastApiMessage = errBody.message;
    }
  }

  // 2. Direct codeload.github.com ZIP download (bypasses api.github.com 60 req/hr 403 rate limits on public repos)
  if (!zipBuffer && !treeFallbackFiles) {
    const direct = await downloadGitHubArchiveViaCodeload({
      ...target,
      owner: resolvedOwner,
      repo: resolvedRepo,
    });
    if (direct.zipBuffer) {
      zipBuffer = direct.zipBuffer;
      ref = direct.refUsed;
    } else if (!effectiveToken || lastStatus === 200) {
      lastStatus = direct.lastStatus;
    }
  }

  if (!zipBuffer && !treeFallbackFiles) {
    if (!effectiveToken) {
      throw new Error(
        `Aucune session GitHub OAuth active reçue sur cette requête et le dépôt « ${resolvedOwner}/${resolvedRepo} » n’est pas accessible publiquement (HTTP ${lastStatus}). Reconnectez votre compte GitHub dans Studio Code > 3. GitHub (OAuth) pour cloner vos dépôts privés sans le rendre public.`
      );
    }

    if (ssoUrl) {
      throw new Error(
        `Votre organisation GitHub exige une autorisation SAML SSO pour l’application OAuth (HTTP ${lastStatus}). Autorisez d’abord le jeton ici : ${ssoUrl} puis relancez le clonage.`
      );
    }

    if (lastStatus === 401) {
      throw new Error(
        `La session OAuth GitHub a expiré ou été révoquée (HTTP 401${
          lastApiMessage ? ` — ${lastApiMessage}` : ''
        }). Cliquez sur « Déconnecter » puis reconnectez votre compte GitHub dans Studio Code > 3. GitHub.`
      );
    }

    if (
      oauthScopes !== null &&
      !oauthScopes
        .split(',')
        .map((s) => s.trim())
        .includes('repo')
    ) {
      throw new Error(
        `Le jeton OAuth connecté ne possède pas la permission « repo » requise pour les dépôts privés (scopes actuels : « ${
          oauthScopes || 'aucun'
        } »). Reconnectez GitHub dans Studio Code > 3. GitHub.`
      );
    }

    if (lastStatus === 403 || lastStatus === 404) {
      throw new Error(
        `GitHub a refusé ou masqué l’accès au dépôt « ${resolvedOwner}/${resolvedRepo} » malgré une session active (HTTP ${lastStatus}${
          lastApiMessage ? ` — ${lastApiMessage}` : ''
        }). S’il appartient à une organisation GitHub, autorisez l’OAuth App dans github.com/settings/connections/applications (ou vérifiez l’orthographe exacte du dépôt).`
      );
    }

    throw new Error(
      `Impossible de cloner « ${resolvedOwner}/${resolvedRepo} » via GitHub (HTTP ${lastStatus}${
        lastApiMessage ? ` — ${lastApiMessage}` : ''
      }).`
    );
  }

  const { files, skippedCount } = treeFallbackFiles
    ? { files: treeFallbackFiles, skippedCount: treeFallbackSkipped }
    : await extractTextFilesFromZipBuffer(zipBuffer!, target.subpath);

  const fallbackName = target.subpath
    ? `${resolvedRepo}-${path.basename(target.subpath)}`
    : repoDisplayName || resolvedRepo;

  const project = createClonedCodeProject({
    name: normalizeCloneTargetName(options.customName, fallbackName),
    description:
      repoDescription?.trim() ||
      `Clone complet depuis GitHub (${resolvedOwner}/${resolvedRepo}, branche ${ref})`,
    sourceKind: 'github',
    sourcePath: target.displayPath,
    files,
    architectureSummary: `Projet cloné depuis GitHub : ${resolvedOwner}/${resolvedRepo} (branche ${ref}${
      target.subpath ? `, sous-dossier ${target.subpath}` : ''
    }). ${files.length} fichiers sources importés${
      skippedCount > 0 ? ` (${skippedCount} binaires/fichiers ignorés)` : ''
    }.`,
  });

  return { project, skippedCount };
}

function walkAllowedDirectory(
  targetReal: string,
  rootReal: string,
  blockTopLevelDataDir: boolean
): {
  files: Array<{ path: string; content: string }>;
  skippedCount: number;
} {
  const stat = fs.lstatSync(targetReal);
  const files: Array<{ path: string; content: string }> = [];
  let totalBytes = 0;
  let skippedCount = 0;

  if (stat.isSymbolicLink()) {
    throw new Error('Les liens symboliques ne sont pas clonés directement par sécurité.');
  }

  if (stat.isFile()) {
    const fileName = path.basename(targetReal);
    const relFromRoot = path.relative(rootReal, targetReal).replace(/\\/g, '/');
    if (
      isExcludedOrSensitivePath(relFromRoot, { blockTopLevelDataDir }) ||
      isExcludedOrSensitivePath(fileName)
    ) {
      throw new Error(
        'Ce fichier est protégé, sensible ou binaire et ne peut pas être cloné.'
      );
    }
    const buf = fs.readFileSync(targetReal);
    if (!isReadableTextBuffer(buf)) {
      throw new Error(
        'Ce fichier est binaire ou dépasse la taille maximale autorisée (512 Ko).'
      );
    }
    return {
      files: [{ path: fileName, content: buf.toString('utf8') }],
      skippedCount: 0,
    };
  }

  if (!stat.isDirectory()) {
    throw new Error('Le chemin indiqué n’est ni un dossier ni un fichier valide.');
  }

  const visit = (currentDir: string, depth: number) => {
    if (depth > MAX_WALK_DEPTH || files.length >= MAX_FILES_PER_PROJECT) {
      return;
    }

    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      if (files.length >= MAX_FILES_PER_PROJECT) {
        skippedCount++;
        continue;
      }

      const fullChild = path.resolve(currentDir, entry.name);
      if (!fullChild.startsWith(currentDir + path.sep)) {
        skippedCount++;
        continue;
      }

      let childStat: fs.Stats;
      try {
        childStat = fs.lstatSync(fullChild);
      } catch {
        skippedCount++;
        continue;
      }

      // Never follow symlinks escaping the allowed directory
      if (childStat.isSymbolicLink()) {
        skippedCount++;
        continue;
      }

      const relFromTarget = path
        .relative(targetReal, fullChild)
        .replace(/\\/g, '/');
      const relFromRoot = path
        .relative(rootReal, fullChild)
        .replace(/\\/g, '/');

      if (
        isExcludedOrSensitivePath(relFromTarget) ||
        isExcludedOrSensitivePath(relFromRoot, { blockTopLevelDataDir })
      ) {
        skippedCount++;
        continue;
      }

      if (childStat.isDirectory()) {
        visit(fullChild, depth + 1);
      } else if (childStat.isFile()) {
        if (
          childStat.size > MAX_FILE_BYTES ||
          totalBytes + childStat.size > MAX_TOTAL_TEXT_BYTES
        ) {
          skippedCount++;
          continue;
        }
        try {
          const buf = fs.readFileSync(fullChild);
          if (!isReadableTextBuffer(buf)) {
            skippedCount++;
            continue;
          }
          totalBytes += buf.length;
          files.push({
            path: relFromTarget,
            content: buf.toString('utf8'),
          });
        } catch {
          skippedCount++;
        }
      }
    }
  };

  visit(targetReal, 0);
  return { files, skippedCount };
}

export type ClonePathResult =
  | {
      status: 'cloned';
      project: CodeProject;
      skippedCount: number;
      sourceKind: CodeProject['clonedFrom'] extends infer T
        ? T extends { sourceKind: infer K }
          ? K
          : string
        : string;
    }
  | {
      status: 'local_machine_path_detected';
      requestedPath: string;
      message: string;
    };

export async function cloneProjectFromPath(options: {
  sourcePath: string;
  customName?: string;
  githubToken?: string;
}): Promise<ClonePathResult> {
  const rawPath = options.sourcePath.trim();
  if (!rawPath || rawPath.includes('\0')) {
    throw new Error('Veuillez fournir un chemin ou une URL valide à cloner.');
  }

  // 1. Studio Code project ID or subpath (e.g. "proj-1234567890ab" or "proj-1234567890ab/src")
  const studioRaw = rawPath.replace(/^studio:\/\//i, '');
  const studioMatch = studioRaw.match(/^(proj-[a-f0-9]{12})(?:\/(.*))?$/i);
  if (studioMatch) {
    const projectId = studioMatch[1].toLowerCase();
    const subpath = studioMatch[2]?.replace(/^\/+|\/+$/g, '');
    const sourceProj = getCodeProjectById(projectId);
    if (!sourceProj) {
      throw new Error(`Projet Studio Code introuvable (${projectId}).`);
    }
    const filteredFiles = sourceProj.files
      .filter((f) => {
        if (!subpath) return true;
        return f.path === subpath || f.path.startsWith(subpath + '/');
      })
      .map((f) => ({
        path:
          subpath && f.path.startsWith(subpath + '/')
            ? f.path.slice(subpath.length + 1)
            : subpath
            ? path.basename(f.path)
            : f.path,
        content: f.content,
        language: f.language,
        description: f.description,
      }));

    if (filteredFiles.length === 0) {
      throw new Error(
        `Aucun fichier trouvé dans le sous-dossier « ${subpath} » du projet ${sourceProj.name}.`
      );
    }

    const cloned = createClonedCodeProject({
      name: normalizeCloneTargetName(
        options.customName,
        subpath
          ? `${sourceProj.name} (${path.basename(subpath)})`
          : `${sourceProj.name} (Clone)`
      ),
      description: `Clone de ${sourceProj.name}${subpath ? ` — dossier ${subpath}` : ''}`,
      sourceKind: 'studio',
      sourcePath: rawPath,
      files: filteredFiles,
      prototypes: subpath ? [] : sourceProj.prototypes,
    });
    return { status: 'cloned', project: cloned, skippedCount: 0, sourceKind: 'studio' };
  }

  // 2. Shared archive/resource ID or slug (e.g. "shr-...", "share://shr-...", "/share/mon-zip")
  if (
    /^share:\/\//i.test(rawPath) ||
    /^\/?share\//i.test(rawPath) ||
    /^shr-[a-z0-9-]+$/i.test(rawPath)
  ) {
    const token = rawPath
      .replace(/^share:\/\//i, '')
      .replace(/^\/?share\//i, '')
      .trim();
    const found = findShareByIdOrSlug(token);
    if (!found) {
      throw new Error(`Ressource partagée introuvable (${rawPath}).`);
    }
    const shareFile = readShareFileBuffer(found.resource.id);
    if (!shareFile) {
      throw new Error(`Fichier source introuvable pour ce partage (${rawPath}).`);
    }
    const { resource, buffer } = shareFile;
    if (resource.kind === 'archive' && buffer) {
      const { files, skippedCount } = await extractTextFilesFromZipBuffer(buffer);
      const cloned = createClonedCodeProject({
        name: normalizeCloneTargetName(options.customName, resource.title),
        description: `Projet cloné depuis l’archive partagée « ${resource.title} »`,
        sourceKind: 'share',
        sourcePath: resource.publicUrl,
        files,
      });
      return {
        status: 'cloned',
        project: cloned,
        skippedCount,
        sourceKind: 'share',
      };
    }
    if (buffer && isReadableTextBuffer(buffer)) {
      const ext = resource.fileExtension || 'txt';
      const cloned = createClonedCodeProject({
        name: normalizeCloneTargetName(options.customName, resource.title),
        description: `Fichier cloné depuis le partage « ${resource.title} »`,
        sourceKind: 'share',
        sourcePath: resource.publicUrl,
        files: [{ path: `${resource.slug}.${ext}`, content: buffer.toString('utf8') }],
      });
      return { status: 'cloned', project: cloned, skippedCount: 0, sourceKind: 'share' };
    }
    throw new Error(
      `La ressource « ${resource.title} » est un fichier média/binaire non convertible en code source.`
    );
  }

  // 3. Check if rawPath points to an allowed workspace directory or file on disk FIRST
  // (so relative workspace paths like "src/components" are preferred over GitHub shorthand)
  const allowedRoots = resolveAllowedCloneRoots();
  const isRemoteUrl = /^https?:\/\//i.test(rawPath) || /^git@/i.test(rawPath);

  if (!isRemoteUrl) {
    const cleanInput = rawPath.replace(/^file:\/\//i, '');
    for (const rootReal of allowedRoots) {
      const candidate = path.isAbsolute(cleanInput)
        ? path.resolve(cleanInput)
        : path.resolve(rootReal, cleanInput);

      if (!isPathInsideRoot(candidate, rootReal)) {
        continue;
      }

      if (fs.existsSync(candidate)) {
        let candidateReal: string;
        try {
          candidateReal = fs.realpathSync(candidate);
        } catch {
          continue;
        }
        if (!isPathInsideRoot(candidateReal, rootReal)) {
          throw new Error(
            'Accès refusé : le chemin cible pointe en dehors du périmètre autorisé.'
          );
        }

        const workspaceRootReal = fs.realpathSync(path.resolve(process.cwd()));
        const blockTopLevelDataDir = candidateReal.startsWith(workspaceRootReal);
        if (
          blockTopLevelDataDir &&
          isPathInsideRoot(candidateReal, path.resolve(workspaceRootReal, 'data'))
        ) {
          throw new Error(
            'Le dossier interne « data » est protégé et ne peut pas être cloné directement. Utilisez un identifiant proj-... ou shr-... pour cloner vos projets/archives.'
          );
        }

        const { files, skippedCount } = walkAllowedDirectory(
          candidateReal,
          rootReal,
          blockTopLevelDataDir
        );

        if (files.length === 0) {
          throw new Error(
            `Aucun fichier source/texte exploitable trouvé dans « ${rawPath} ».`
          );
        }

        const displayName =
          path.basename(candidateReal) ||
          path.basename(cleanInput) ||
          'dossier-clone';
        const cloned = createClonedCodeProject({
          name: normalizeCloneTargetName(options.customName, displayName),
          description: `Copie clonée depuis le chemin d’espace de travail « ${rawPath} »`,
          sourceKind: 'workspace',
          sourcePath: rawPath,
          files,
          architectureSummary: `Dossier cloné depuis « ${rawPath} » (${files.length} fichiers importés${
            skippedCount > 0 ? `, ${skippedCount} éléments exclus par sécurité/binaire` : ''
          }).`,
        });

        return {
          status: 'cloned',
          project: cloned,
          skippedCount,
          sourceKind: 'workspace',
        };
      }
    }
  }

  // 4. GitHub URL or owner/repo shorthand
  const ghTarget = parseGitHubTarget(rawPath);
  if (ghTarget) {
    const { project, skippedCount } = await cloneFromGitHubTarget(ghTarget, {
      customName: options.customName,
      githubToken: options.githubToken,
    });
    return {
      status: 'cloned',
      project,
      skippedCount,
      sourceKind: 'github',
    };
  }

  // 5. GitLab repository or Remote HTTPS ZIP URL (SSRF-validated)
  if (/^https?:\/\//i.test(rawPath)) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawPath);
    } catch {
      throw new Error('URL invalide.');
    }
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      throw new Error('Seules les URL HTTP/HTTPS publiques sont supportées.');
    }

    // Support GitLab public repo URLs (https://gitlab.com/group/repo)
    if (parsedUrl.hostname.toLowerCase() === 'gitlab.com') {
      const glParts = parsedUrl.pathname.replace(/\.git$/i, '').split('/').filter(Boolean);
      const treeIdx = glParts.indexOf('-');
      const repoParts = treeIdx > 0 ? glParts.slice(0, treeIdx) : glParts;
      if (repoParts.length >= 2) {
        const repoSlug = repoParts[repoParts.length - 1];
        const branchRef =
          treeIdx > 0 && glParts[treeIdx + 1] === 'tree' && glParts[treeIdx + 2]
            ? glParts[treeIdx + 2]
            : 'main';
        const subpath =
          treeIdx > 0 && glParts[treeIdx + 1] === 'tree' && glParts.length > treeIdx + 3
            ? glParts.slice(treeIdx + 3).join('/')
            : undefined;
        const baseProjectPath = repoParts.map(encodeURIComponent).join('/');
        for (const candidateRef of Array.from(new Set([branchRef, 'main', 'master']))) {
          const archiveUrl = `https://gitlab.com/${baseProjectPath}/-/archive/${encodeURIComponent(
            candidateRef
          )}/${encodeURIComponent(repoSlug)}-${encodeURIComponent(candidateRef)}.zip`;
          const glRes = await fetchSafeWithPublicRedirects(archiveUrl, {
            Accept: 'application/zip, application/octet-stream, */*',
          });
          if (glRes.ok) {
            const buf = await readBoundedResponseBuffer(glRes);
            const { files, skippedCount } = await extractTextFilesFromZipBuffer(
              buf,
              subpath
            );
            const cloned = createClonedCodeProject({
              name: normalizeCloneTargetName(options.customName, repoSlug),
              description: `Clone depuis GitLab (${repoParts.join('/')}, branche ${candidateRef})`,
              sourceKind: 'zip-url',
              sourcePath: rawPath,
              files,
            });
            return {
              status: 'cloned',
              project: cloned,
              skippedCount,
              sourceKind: 'zip-url',
            };
          }
        }
      }
    }

    const res = await fetchSafeWithPublicRedirects(parsedUrl.toString(), {
      Accept: 'application/zip, application/octet-stream, */*',
    });
    if (res.status === 401 || res.status === 403) {
      throw new Error(
        `Le serveur distant (${parsedUrl.hostname}) a refusé l’accès (HTTP ${res.status}). S’il s’agit d’un dépôt privé ou protégé, connectez votre compte dans Studio Code, ou importez le dossier via « Choisir un dossier sur cet ordinateur » / envoyez le fichier .zip.`
      );
    }
    if (!res.ok) {
      throw new Error(
        `Impossible de télécharger l’archive depuis cette URL (HTTP ${res.status}).`
      );
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const isZipLike =
      contentType.includes('zip') ||
      contentType.includes('octet-stream') ||
      parsedUrl.pathname.toLowerCase().endsWith('.zip');

    if (!isZipLike) {
      throw new Error(
        'Cette URL ne pointe pas vers un dépôt GitHub/GitLab ni une archive ZIP téléchargeable.'
      );
    }

    const buf = await readBoundedResponseBuffer(res);
    const { files, skippedCount } = await extractTextFilesFromZipBuffer(buf);
    const baseName =
      path.basename(parsedUrl.pathname, '.zip') || parsedUrl.hostname;
    const cloned = createClonedCodeProject({
      name: normalizeCloneTargetName(options.customName, baseName),
      description: `Projet cloné depuis l’archive ${parsedUrl.hostname}`,
      sourceKind: 'zip-url',
      sourcePath: parsedUrl.toString(),
      files,
    });

    return {
      status: 'cloned',
      project: cloned,
      skippedCount,
      sourceKind: 'zip-url',
    };
  }

  // 6. Existing Studio project by exact slug or name fallback
  const existingProjects = listCodeProjects();
  const normalizedNeedle = rawPath.toLowerCase();
  const matchedProj = existingProjects.find(
    (p) =>
      p.slug.toLowerCase() === normalizedNeedle ||
      p.name.toLowerCase() === normalizedNeedle
  );
  if (matchedProj) {
    const cloned = createClonedCodeProject({
      name: normalizeCloneTargetName(
        options.customName,
        `${matchedProj.name} (Clone)`
      ),
      description: `Clone de ${matchedProj.name}`,
      sourceKind: 'studio',
      sourcePath: matchedProj.id,
      files: matchedProj.files,
      prototypes: matchedProj.prototypes,
    });
    return {
      status: 'cloned',
      project: cloned,
      skippedCount: 0,
      sourceKind: 'studio',
    };
  }

  // 7. Personal local OS path (e.g. C:\Users\... or /Users/...) not present on server
  if (looksLikeUserPersonalMachinePath(rawPath)) {
    return {
      status: 'local_machine_path_detected',
      requestedPath: rawPath,
      message: `Le chemin « ${rawPath} » correspond à un emplacement local de votre poste ou hors périmètre serveur. Par sécurité web, le serveur ne peut pas lire votre disque dur directement à partir d’un texte : utilisez le bouton « Choisir un dossier sur cet ordinateur » dans Studio Code (ou glissez un ZIP dans la discussion) pour cloner instantanément tout le dossier.`,
    };
  }

  throw new Error(
    `Chemin introuvable ou non supporté : « ${rawPath} ». Formats acceptés : URL ou chemin GitHub (owner/repo ou https://github.com/owner/repo), chemin de dossier de l’espace de travail (ex. src/components), identifiant Studio/Partage (proj-... / shr-...), ou sélection directe d’un dossier local dans Studio Code.`
  );
}

export function cloneProjectFromUploadedFolder(options: {
  folderName: string;
  originalPathHint?: string;
  files: Array<{ path: string; content: string }>;
}): { project: CodeProject; skippedCount: number } {
  if (!Array.isArray(options.files) || options.files.length === 0) {
    throw new Error('Aucun fichier texte/code n’a été transmis depuis ce dossier.');
  }

  const sanitized: Array<{ path: string; content: string }> = [];
  let totalBytes = 0;
  let skippedCount = 0;

  for (const item of options.files) {
    if (!item || typeof item.path !== 'string' || typeof item.content !== 'string') {
      skippedCount++;
      continue;
    }
    const cleanPath = sanitizeProjectFilePath(item.path);
    if (!cleanPath || isExcludedOrSensitivePath(cleanPath)) {
      skippedCount++;
      continue;
    }
    const sizeBytes = Buffer.byteLength(item.content, 'utf8');
    if (sizeBytes > MAX_FILE_BYTES || totalBytes + sizeBytes > MAX_TOTAL_TEXT_BYTES) {
      skippedCount++;
      continue;
    }
    if (item.content.includes('\0')) {
      skippedCount++;
      continue;
    }
    if (sanitized.length >= MAX_FILES_PER_PROJECT) {
      skippedCount++;
      continue;
    }
    totalBytes += sizeBytes;
    sanitized.push({ path: cleanPath, content: item.content });
  }

  if (sanitized.length === 0) {
    throw new Error(
      'Tous les fichiers de ce dossier étaient soit binaires, soit sensibles (.env, clés), soit vides.'
    );
  }

  const folderLabel = options.folderName.trim() || 'dossier-local';
  const sourceLabel = options.originalPathHint?.trim() || folderLabel;
  const project = createClonedCodeProject({
    name: normalizeCloneTargetName(options.folderName, folderLabel),
    description: `Dossier local « ${folderLabel} » cloné dans Sora Studio`,
    sourceKind: 'local-folder',
    sourcePath: sourceLabel,
    files: sanitized,
    architectureSummary: `Dossier local « ${sourceLabel} » cloné avec succès (${sanitized.length} fichiers sources${
      skippedCount > 0 ? `, ${skippedCount} fichiers exclus (.git/node_modules/.env/binaires)` : ''
    }).`,
  });

  return { project, skippedCount };
}

const GITHUB_ACCOUNT_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;
const GITHUB_RESERVED_PATHS = new Set([
  'settings',
  'explore',
  'topics',
  'trending',
  'collections',
  'events',
  'sponsors',
  'marketplace',
  'pricing',
  'features',
  'enterprise',
  'login',
  'signup',
  'orgs',
  'users',
  'search',
  'notifications',
  'issues',
  'pulls',
]);

export function normalizeGitHubAccountName(rawAccount: string): string {
  let cleaned = rawAccount.trim().replace(/^@+/, '');
  if (!cleaned) {
    throw new Error('Veuillez indiquer un nom de compte ou une URL GitHub.');
  }

  if (/^github\.com\//i.test(cleaned)) {
    cleaned = `https://${cleaned}`;
  }

  if (/^https?:\/\/(www\.)?github\.com\//i.test(cleaned)) {
    let parsed: URL;
    try {
      parsed = new URL(cleaned);
    } catch {
      throw new Error('URL de compte GitHub invalide.');
    }
    const segs = parsed.pathname.split('/').filter(Boolean);
    if (segs.length >= 2 && segs[0].toLowerCase() === 'orgs') {
      cleaned = segs[1];
    } else if (segs.length >= 1) {
      cleaned = segs[0];
    } else {
      throw new Error('Nom de compte GitHub manquant dans l’URL.');
    }
  }

  cleaned = cleaned.replace(/\/+$/, '').trim();
  if (
    !GITHUB_ACCOUNT_RE.test(cleaned) ||
    GITHUB_RESERVED_PATHS.has(cleaned.toLowerCase())
  ) {
    throw new Error(
      `Nom de compte GitHub invalide : « ${rawAccount} ». Exemple attendu : babacarmbow ou https://github.com/babacarmbow.`
    );
  }
  return cleaned;
}

interface GitHubApiRepoItem {
  name?: string;
  full_name?: string;
  description?: string | null;
  language?: string | null;
  private?: boolean;
  fork?: boolean;
  stargazers_count?: number;
  default_branch?: string;
  updated_at?: string | null;
  html_url?: string;
}

function decodeHtmlEntitiesSimple(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

async function listGitHubReposViaWebHtml(
  account: string,
  includeForks: boolean,
  maxPages = 4
): Promise<GitHubRepoSummary[]> {
  const seen = new Map<string, GitHubRepoSummary>();
  const blockedNames = new Set([
    'repositories',
    'people',
    'teams',
    'projects',
    'packages',
    'settings',
    'sponsors',
    'discussions',
    'security',
  ]);

  const escapedAccount = account.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const userHrefRe = new RegExp(
    `href="/${escapedAccount}/([a-zA-Z0-9._-]+)"[^>]*itemprop="name codeRepository"`,
    'gi'
  );
  const orgHrefRe = new RegExp(
    `href="/${escapedAccount}/([a-zA-Z0-9._-]+)"`,
    'gi'
  );

  // Try user profile tabs first, then orgs repositories page
  const isOrgCheckUrl = `https://github.com/orgs/${encodeURIComponent(
    account
  )}/repositories`;

  let mode: 'user' | 'org' = 'user';
  for (let page = 1; page <= maxPages; page++) {
    const pageUrl =
      mode === 'user'
        ? `https://github.com/${encodeURIComponent(account)}?tab=repositories&page=${page}`
        : `${isOrgCheckUrl}?page=${page}`;

    const res = await fetchSafeWithPublicRedirects(pageUrl, {
      Accept: 'text/html,application/xhtml+xml',
    });

    if (res.status === 404 && mode === 'user' && page === 1) {
      mode = 'org';
      page = 0; // retry page 1 as org
      continue;
    }
    if (!res.ok) {
      if (page === 1 && seen.size === 0) {
        throw new Error(
          `Compte GitHub « ${account} » introuvable ou inaccessible (HTTP ${res.status}).`
        );
      }
      break;
    }

    const html = await res.text();
    if (
      mode === 'user' &&
      page === 1 &&
      !userHrefRe.test(html) &&
      html.includes(`/orgs/${account}/repositories`)
    ) {
      mode = 'org';
      page = 0;
      continue;
    }
    userHrefRe.lastIndex = 0;

    let addedOnPage = 0;
    if (mode === 'user') {
      const blocks = html.split('<li ');
      for (const block of blocks) {
        const repoMatch = block.match(
          new RegExp(
            `href="/${escapedAccount}/([a-zA-Z0-9._-]+)"[^>]*itemprop="name codeRepository"`,
            'i'
          )
        );
        if (!repoMatch) continue;
        const name = repoMatch[1];
        if (!name || seen.has(name.toLowerCase())) continue;
        const isFork = /Forked from/i.test(block);
        if (!includeForks && isFork) continue;

        const descMatch = block.match(
          /itemprop="description"[^>]*>([\s\S]*?)<\/p>/i
        );
        const langMatch = block.match(
          /itemprop="programmingLanguage"[^>]*>([\s\S]*?)<\/span>/i
        );
        const desc = descMatch
          ? decodeHtmlEntitiesSimple(descMatch[1].replace(/<[^>]+>/g, ''))
          : null;
        const lang = langMatch
          ? decodeHtmlEntitiesSimple(langMatch[1].replace(/<[^>]+>/g, ''))
          : null;

        seen.set(name.toLowerCase(), {
          name,
          fullName: `${account}/${name}`,
          description: desc || null,
          language: lang || null,
          isPrivate: false,
          isFork,
          stars: 0,
          defaultBranch: 'main',
          updatedAt: null,
          htmlUrl: `https://github.com/${account}/${name}`,
        });
        addedOnPage++;
      }
    } else {
      orgHrefRe.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = orgHrefRe.exec(html)) !== null) {
        const name = match[1];
        if (
          !name ||
          blockedNames.has(name.toLowerCase()) ||
          seen.has(name.toLowerCase())
        ) {
          continue;
        }
        seen.set(name.toLowerCase(), {
          name,
          fullName: `${account}/${name}`,
          description: null,
          language: null,
          isPrivate: false,
          isFork: false,
          stars: 0,
          defaultBranch: 'main',
          updatedAt: null,
          htmlUrl: `https://github.com/${account}/${name}`,
        });
        addedOnPage++;
      }
    }

    if (addedOnPage === 0) break;
    if (seen.size >= 250) break;
  }

  return Array.from(seen.values());
}

export async function listGitHubAccountRepositories(options: {
  account: string;
  githubToken?: string;
  authenticatedLogin?: string;
  includeForks?: boolean;
  maxPages?: number;
}): Promise<{
  account: string;
  includesPrivate: boolean;
  totalReturned: number;
  repositories: GitHubRepoSummary[];
  source: 'api' | 'web';
}> {
  const account = normalizeGitHubAccountName(options.account);
  const includeForks = options.includeForks !== false;
  const maxPages = Math.max(1, Math.min(options.maxPages ?? 3, 5));
  const effectiveToken =
    options.githubToken?.trim() ||
    process.env['GITHUB_TOKEN']?.trim() ||
    process.env['GH_TOKEN']?.trim() ||
    undefined;

  const isOwnConnectedAccount = Boolean(
    effectiveToken &&
      options.authenticatedLogin &&
      options.authenticatedLogin.toLowerCase() === account.toLowerCase()
  );

  const collected: GitHubRepoSummary[] = [];
  const seenNames = new Set<string>();
  let useOrgEndpoint = false;
  let apiRateLimitedOrFailed = false;
  let ownAuthError: string | null = null;

  for (let page = 1; page <= maxPages; page++) {
    let apiUrl: string;
    if (isOwnConnectedAccount) {
      apiUrl = `https://api.github.com/user/repos?affiliation=owner,collaborator,organization_member&sort=updated&per_page=100&page=${page}`;
    } else if (useOrgEndpoint) {
      apiUrl = `https://api.github.com/orgs/${encodeURIComponent(
        account
      )}/repos?type=all&sort=updated&per_page=100&page=${page}`;
    } else {
      apiUrl = `https://api.github.com/users/${encodeURIComponent(
        account
      )}/repos?type=all&sort=updated&per_page=100&page=${page}`;
    }

    try {
      const res = await fetchSafeWithPublicRedirects(
        apiUrl,
        {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        effectiveToken
      );

      if (res.status === 404 && !isOwnConnectedAccount && !useOrgEndpoint && page === 1) {
        useOrgEndpoint = true;
        page = 0;
        continue;
      }

      if (res.status === 404 && page === 1) {
        throw new Error(`Compte ou organisation GitHub « ${account} » introuvable.`);
      }

      if (res.status === 403 || res.status === 429 || res.status === 401) {
        if (isOwnConnectedAccount && (res.status === 401 || res.status === 403)) {
          const errJson = (await res.json().catch(() => ({}))) as {
            message?: string;
          };
          const sso = parseGitHubSsoUrl(res.headers.get('x-github-sso'));
          ownAuthError = sso
            ? `Autorisation SAML SSO requise sur GitHub pour lister vos dépôts privés : ${sso}`
            : `Impossible de lister vos dépôts privés avec la session GitHub actuelle (HTTP ${res.status}${
                errJson?.message ? ` — ${errJson.message}` : ''
              }). Reconnectez votre compte GitHub dans Studio Code > 3. GitHub.`;
        }
        apiRateLimitedOrFailed = true;
        break;
      }

      if (!res.ok) {
        apiRateLimitedOrFailed = true;
        break;
      }

      const items = (await res.json().catch(() => [])) as GitHubApiRepoItem[];
      if (!Array.isArray(items) || items.length === 0) break;

      for (const item of items) {
        const name = typeof item.name === 'string' ? item.name.trim() : '';
        if (!name || seenNames.has(name.toLowerCase())) continue;
        if (!includeForks && item.fork) continue;
        seenNames.add(name.toLowerCase());
        collected.push({
          name,
          fullName: item.full_name || `${account}/${name}`,
          description: item.description ?? null,
          language: item.language ?? null,
          isPrivate: Boolean(item.private),
          isFork: Boolean(item.fork),
          stars: typeof item.stargazers_count === 'number' ? item.stargazers_count : 0,
          defaultBranch: item.default_branch || 'main',
          updatedAt: item.updated_at ?? null,
          htmlUrl: item.html_url || `https://github.com/${account}/${name}`,
        });
      }

      if (items.length < 100) break;
    } catch (err) {
      if (err instanceof Error && err.message.includes('introuvable')) {
        throw err;
      }
      apiRateLimitedOrFailed = true;
      break;
    }
  }

  if (ownAuthError && collected.length === 0) {
    throw new Error(ownAuthError);
  }

  if (apiRateLimitedOrFailed && collected.length === 0) {
    const htmlRepos = await listGitHubReposViaWebHtml(
      account,
      includeForks,
      maxPages
    );
    return {
      account,
      includesPrivate: false,
      totalReturned: htmlRepos.length,
      repositories: htmlRepos,
      source: 'web',
    };
  }

  return {
    account,
    includesPrivate: isOwnConnectedAccount,
    totalReturned: collected.length,
    repositories: collected,
    source: 'api',
  };
}

export async function cloneGitHubAccountProjects(options: {
  account: string;
  repoNames?: string[];
  cloneAll?: boolean;
  includeForks?: boolean;
  offset?: number;
  limit?: number;
  githubToken?: string;
  authenticatedLogin?: string;
}): Promise<{
  account: string;
  totalListed: number;
  clonedProjects: CodeProject[];
  failedRepos: Array<{ name: string; error: string }>;
  hasMore: boolean;
  nextOffset: number;
}> {
  const account = normalizeGitHubAccountName(options.account);
  const offset = Math.max(0, Math.floor(options.offset ?? 0));
  const limit = Math.max(1, Math.min(Math.floor(options.limit ?? 20), 25));

  let targetTargets: Array<{ owner: string; repo: string; branch?: string; name: string }> = [];
  let totalListed = 0;
  let hasMore = false;
  let nextOffset = offset;

  if (Array.isArray(options.repoNames) && options.repoNames.length > 0) {
    const cleanNames = Array.from(
      new Set(
        options.repoNames
          .map((r) => r.trim().replace(/^.*\/([^/]+)$/, '$1').replace(/\.git$/i, ''))
          .filter((r) => GH_SEGMENT_RE.test(r))
      )
    ).slice(0, limit);

    if (cleanNames.length === 0) {
      throw new Error('Aucun nom de projet GitHub valide fourni.');
    }

    totalListed = cleanNames.length;
    targetTargets = cleanNames.map((name) => ({
      owner: account,
      repo: name,
      name,
    }));
  } else {
    if (!options.cloneAll) {
      throw new Error(
        'Précisez le ou les noms de projets à cloner, ou activez cloneAll pour cloner tout le compte.'
      );
    }

    const listed = await listGitHubAccountRepositories({
      account,
      githubToken: options.githubToken,
      authenticatedLogin: options.authenticatedLogin,
      includeForks: options.includeForks !== false,
    });

    totalListed = listed.repositories.length;
    if (totalListed === 0) {
      throw new Error(
        `Aucun dépôt trouvé sur le compte GitHub « ${account} ».`
      );
    }

    const slice = listed.repositories.slice(offset, offset + limit);
    hasMore = offset + slice.length < totalListed;
    nextOffset = offset + slice.length;

    targetTargets = slice.map((repo) => {
      const [ownerPart, repoPart] = repo.fullName.includes('/')
        ? repo.fullName.split('/')
        : [account, repo.name];
      return {
        owner: ownerPart || account,
        repo: repoPart || repo.name,
        branch: repo.defaultBranch,
        name: repo.name,
      };
    });
  }

  const clonedProjects: CodeProject[] = [];
  const failedRepos: Array<{ name: string; error: string }> = [];

  // Clone safely in batches of 3 to avoid overwhelming upstream network
  for (let i = 0; i < targetTargets.length; i += 3) {
    const batch = targetTargets.slice(i, i + 3);
    const settled = await Promise.allSettled(
      batch.map(async (item) => {
        const parsedTarget: ParsedGitHubTarget = {
          owner: item.owner,
          repo: item.repo,
          ref: item.branch,
          displayPath: `https://github.com/${item.owner}/${item.repo}`,
        };
        const res = await cloneFromGitHubTarget(parsedTarget, {
          githubToken: options.githubToken,
        });
        return { item, project: res.project };
      })
    );

    for (let j = 0; j < settled.length; j++) {
      const outcome = settled[j];
      const targetItem = batch[j];
      if (outcome.status === 'fulfilled') {
        clonedProjects.push(outcome.value.project);
      } else {
        failedRepos.push({
          name: targetItem.name,
          error:
            outcome.reason instanceof Error
              ? outcome.reason.message
              : 'Échec du clonage de ce dépôt.',
        });
      }
    }
  }

  return {
    account,
    totalListed,
    clonedProjects,
    failedRepos,
    hasMore,
    nextOffset,
  };
}
