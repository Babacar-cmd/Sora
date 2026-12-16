import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import type { CodeProject } from '../src/types/sora.ts';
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

    const requestHeaders: Record<string, string> = {
      'User-Agent': 'sora-studio-cloner',
      ...headers,
    };
    if (githubToken && parsed.hostname === 'api.github.com') {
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

async function cloneFromGitHubTarget(
  target: ParsedGitHubTarget,
  options: {
    customName?: string;
    githubToken?: string;
  }
): Promise<{ project: CodeProject; skippedCount: number }> {
  let zipBuffer: Buffer | null = null;
  let ref = target.ref || 'main';
  let repoDisplayName = target.repo;
  let repoDescription: string | null = null;
  let lastStatus = 404;

  // 1. If user has an authenticated GitHub OAuth token, query GitHub API first (supports private repos + higher quota)
  if (options.githubToken) {
    const metaUrl = `https://api.github.com/repos/${encodeURIComponent(
      target.owner
    )}/${encodeURIComponent(target.repo)}`;

    const metaRes = await fetchSafeWithPublicRedirects(
      metaUrl,
      {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      options.githubToken
    );

    lastStatus = metaRes.status;
    if (metaRes.ok) {
      const repoMeta = (await metaRes.json().catch(() => ({}))) as {
        name?: string;
        description?: string | null;
        default_branch?: string;
      };
      repoDisplayName = repoMeta.name || target.repo;
      repoDescription = repoMeta.description ?? null;
      ref = target.ref || repoMeta.default_branch || 'main';

      const zipUrl = `https://api.github.com/repos/${encodeURIComponent(
        target.owner
      )}/${encodeURIComponent(target.repo)}/zipball/${encodeURIComponent(ref)}`;

      const zipRes = await fetchSafeWithPublicRedirects(
        zipUrl,
        {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        options.githubToken
      );
      lastStatus = zipRes.status;
      if (zipRes.ok) {
        zipBuffer = await readBoundedResponseBuffer(zipRes);
      }
    }
  }

  // 2. Direct codeload.github.com ZIP download (bypasses api.github.com 60 req/hr 403 rate limits on public repos)
  if (!zipBuffer) {
    const direct = await downloadGitHubArchiveViaCodeload(target);
    if (direct.zipBuffer) {
      zipBuffer = direct.zipBuffer;
      ref = direct.refUsed;
    } else if (!options.githubToken || lastStatus === 200) {
      lastStatus = direct.lastStatus;
    }
  }

  if (!zipBuffer) {
    if (!options.githubToken) {
      throw new Error(
        `Le dépôt GitHub « ${target.owner}/${target.repo} » est privé ou son accès est restreint (HTTP ${lastStatus}). Vous n’avez pas besoin de le rendre public : connectez votre compte GitHub dans Studio Code > 3. GitHub (OAuth) pour cloner vos dépôts privés, ou importez le dossier via « Choisir un dossier sur cet ordinateur » / un fichier ZIP.`
      );
    }
    throw new Error(
      `Accès refusé par GitHub sur « ${target.owner}/${target.repo} » (HTTP ${lastStatus}). Vérifiez que le compte GitHub connecté a bien accès à ce dépôt (et l’autorisation SSO éventuelle), ou sélectionnez le dossier local / une archive ZIP dans Studio Code.`
    );
  }

  const { files, skippedCount } = await extractTextFilesFromZipBuffer(
    zipBuffer,
    target.subpath
  );

  const fallbackName = target.subpath
    ? `${target.repo}-${path.basename(target.subpath)}`
    : repoDisplayName || target.repo;

  const project = createClonedCodeProject({
    name: normalizeCloneTargetName(options.customName, fallbackName),
    description:
      repoDescription?.trim() ||
      `Clone complet depuis GitHub (${target.owner}/${target.repo}, branche ${ref})`,
    sourceKind: 'github',
    sourcePath: target.displayPath,
    files,
    architectureSummary: `Projet cloné depuis GitHub : ${target.owner}/${target.repo} (branche ${ref}${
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
