import JSZip from 'jszip';
import type {
  DeviceEnvironmentSummary,
  DeviceFileCategory,
  DeviceInventoryEntry,
  DeviceInventorySnapshot,
} from '../types/sora';

const MAX_INDEXED_FILES = 2500;
const MAX_DIRECTORY_DEPTH = 10;
const MAX_TEXT_PREVIEW_BYTES = 250 * 1024;
const MAX_LOCAL_ZIP_BYTES = 60 * 1024 * 1024;

const DOCUMENT_EXTS = new Set([
  'pdf', 'doc', 'docx', 'odt', 'rtf', 'txt', 'md', 'ppt', 'pptx', 'odp', 'xls', 'xlsx', 'ods',
]);
const IMAGE_EXTS = new Set([
  'png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp', 'avif', 'heic', 'heif', 'ico', 'tif', 'tiff',
]);
const MEDIA_EXTS = new Set([
  'mp4', 'mov', 'avi', 'mkv', 'webm', 'm4v', 'mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac', 'wma',
]);
const CODE_EXTS = new Set([
  'ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'py', 'go', 'rs', 'java', 'kt', 'swift', 'c', 'cpp',
  'h', 'hpp', 'cs', 'php', 'rb', 'sh', 'bash', 'ps1', 'sql', 'html', 'css', 'scss', 'vue', 'svelte', 'dart',
]);
const DATA_EXTS = new Set([
  'json', 'yaml', 'yml', 'toml', 'xml', 'csv', 'tsv', 'ini', 'env', 'log', 'ndjson', 'db', 'sqlite',
]);
const ARCHIVE_EXTS = new Set([
  'zip', 'tar', 'gz', 'tgz', 'bz2', '7z', 'rar', 'xz',
]);
const TEXT_PREVIEW_EXTS = new Set([
  'txt', 'md', 'csv', 'tsv', 'json', 'yaml', 'yml', 'toml', 'xml', 'ini', 'log', 'ndjson',
  'ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'py', 'go', 'rs', 'java', 'kt', 'swift', 'c', 'cpp',
  'h', 'hpp', 'cs', 'php', 'rb', 'sh', 'bash', 'sql', 'html', 'css', 'scss', 'vue', 'svelte', 'dart',
]);

// Local in-memory file map: real File objects stay strictly on the user's device until explicitly selected
const localDeviceFiles = new Map<string, File>();

export function getLocalDeviceFile(id: string): File | undefined {
  return localDeviceFiles.get(id);
}

export function getLocalDeviceFiles(ids: string[]): File[] {
  const out: File[] = [];
  for (const id of ids) {
    const f = localDeviceFiles.get(id);
    if (f) out.push(f);
  }
  return out;
}

export function clearLocalDeviceFiles(): void {
  localDeviceFiles.clear();
}

export function formatBytesFr(bytes?: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} Go`;
}

export const DEVICE_CATEGORY_LABELS: Record<DeviceFileCategory, string> = {
  document: 'Documents',
  image: 'Images',
  media: 'Vidéos & Audio',
  code: 'Code',
  data: 'Données & Logs',
  archive: 'Archives',
  other: 'Autres',
};

function getExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  if (idx <= 0 || idx === name.length - 1) return '';
  return name.slice(idx + 1).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12);
}

function classifyFile(name: string, mimeType: string): DeviceFileCategory {
  const ext = getExtension(name);
  const m = (mimeType || '').toLowerCase();
  if (m.startsWith('image/') || IMAGE_EXTS.has(ext)) return 'image';
  if (m.startsWith('video/') || m.startsWith('audio/') || MEDIA_EXTS.has(ext)) return 'media';
  if (ARCHIVE_EXTS.has(ext) || m.includes('zip') || m.includes('gzip')) return 'archive';
  if (DOCUMENT_EXTS.has(ext) || m === 'application/pdf') return 'document';
  if (CODE_EXTS.has(ext)) return 'code';
  if (DATA_EXTS.has(ext) || m === 'application/json' || m === 'text/csv') return 'data';
  if (m.startsWith('text/')) return 'document';
  return 'other';
}

function sanitizeRelativePath(raw: string, fallbackName: string): string {
  const normalized = (raw || fallbackName).replace(/\\/g, '/').trim();
  const segments = normalized
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s && s !== '.' && s !== '..' && !/[\0]/.test(s));
  return segments.length > 0 ? segments.join('/') : fallbackName.replace(/[\\/\0]/g, '_');
}

function detectOsLabel(ua: string, platform: string): string {
  const lower = `${ua} ${platform}`.toLowerCase();
  if (/iphone|ipad|ipod/.test(lower)) return 'iOS / iPadOS';
  if (/android/.test(lower)) return 'Android';
  if (/win/.test(lower)) return 'Windows';
  if (/mac/.test(lower)) return 'macOS';
  if (/cros/.test(lower)) return 'ChromeOS';
  if (/linux/.test(lower)) return 'Linux';
  return platform || 'Appareil web';
}

function detectBrowserLabel(ua: string): string {
  if (/edg\//i.test(ua)) return 'Microsoft Edge';
  if (/opr\/|opera/i.test(ua)) return 'Opera';
  if (/chrome\//i.test(ua) && !/chromium/i.test(ua)) return 'Google Chrome';
  if (/firefox\//i.test(ua)) return 'Mozilla Firefox';
  if (/safari\//i.test(ua) && !/chrome\//i.test(ua)) return 'Safari';
  return 'Navigateur web';
}

export function supportsNativeDirectoryPicker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker ===
      'function'
  );
}

export async function collectDeviceEnvironment(): Promise<DeviceEnvironmentSummary> {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    getBattery?: () => Promise<{ level?: number; charging?: boolean }>;
  };
  const ua = nav.userAgent || '';
  const platform = nav.platform || '';
  let timezone = 'Inconnu';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Inconnu';
  } catch {
    timezone = 'Inconnu';
  }

  let storageUsageBytes: number | undefined;
  let storageQuotaBytes: number | undefined;
  try {
    if (nav.storage?.estimate) {
      const est = await nav.storage.estimate();
      if (typeof est.usage === 'number') storageUsageBytes = est.usage;
      if (typeof est.quota === 'number') storageQuotaBytes = est.quota;
    }
  } catch {
    // ignore storage estimate denial
  }

  let batteryLevelPct: number | undefined;
  let batteryCharging: boolean | undefined;
  try {
    if (typeof nav.getBattery === 'function') {
      const bat = await nav.getBattery();
      if (typeof bat.level === 'number' && Number.isFinite(bat.level)) {
        batteryLevelPct = Math.round(bat.level * 100);
      }
      if (typeof bat.charging === 'boolean') {
        batteryCharging = bat.charging;
      }
    }
  } catch {
    // ignore unsupported battery API
  }

  return {
    platformLabel: detectOsLabel(ua, platform),
    browserLabel: detectBrowserLabel(ua),
    language: nav.language || 'fr',
    timezone,
    screenResolution:
      typeof window !== 'undefined' && window.screen
        ? `${window.screen.width} × ${window.screen.height}`
        : '—',
    devicePixelRatio:
      typeof window !== 'undefined' && window.devicePixelRatio
        ? Math.round(window.devicePixelRatio * 10) / 10
        : 1,
    cpuCores:
      typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0
        ? nav.hardwareConcurrency
        : undefined,
    memoryGb:
      typeof nav.deviceMemory === 'number' && nav.deviceMemory > 0
        ? nav.deviceMemory
        : undefined,
    online: typeof nav.onLine === 'boolean' ? nav.onLine : true,
    storageUsageBytes,
    storageQuotaBytes,
    batteryLevelPct,
    batteryCharging,
    supportsDirectoryPicker: supportsNativeDirectoryPicker(),
    collectedAt: Date.now(),
  };
}

function makeEmptyCategoryCounts(): Record<DeviceFileCategory, number> {
  return {
    document: 0,
    image: 0,
    media: 0,
    code: 0,
    data: 0,
    archive: 0,
    other: 0,
  };
}

export function buildDeviceInventoryFromFiles(
  filePairs: Array<{ file: File; relativePath?: string }>,
  options: {
    rootLabel: string;
    sourceMethod: DeviceInventorySnapshot['sourceMethod'];
  }
): DeviceInventorySnapshot {
  localDeviceFiles.clear();

  const categoryCounts = makeEmptyCategoryCounts();
  const categoryBytes = makeEmptyCategoryCounts();
  const folders = new Set<string>();
  const entries: DeviceInventoryEntry[] = [];
  let totalBytes = 0;
  let truncatedCount = 0;

  for (let i = 0; i < filePairs.length; i += 1) {
    const pair = filePairs[i];
    const file = pair.file;
    const rawRel =
      pair.relativePath ||
      (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
      file.name;
    const relativePath = sanitizeRelativePath(rawRel, file.name);
    const parts = relativePath.split('/');
    const folderPath = parts.length > 1 ? parts.slice(0, -1).join('/') : '/';
    if (parts.length > 1) {
      let acc = '';
      for (let p = 0; p < parts.length - 1; p += 1) {
        acc = acc ? `${acc}/${parts[p]}` : parts[p];
        folders.add(acc);
      }
    }

    const category = classifyFile(file.name, file.type);
    const size = Number.isFinite(file.size) && file.size >= 0 ? file.size : 0;
    totalBytes += size;
    categoryCounts[category] += 1;
    categoryBytes[category] += size;

    if (entries.length >= MAX_INDEXED_FILES) {
      truncatedCount += 1;
      continue;
    }

    const id = `devf-${i + 1}-${file.size}-${file.lastModified}`;
    localDeviceFiles.set(id, file);
    entries.push({
      id,
      name: file.name,
      relativePath,
      folderPath,
      extension: getExtension(file.name),
      category,
      mimeType: file.type || 'application/octet-stream',
      sizeBytes: size,
      lastModified: Number.isFinite(file.lastModified) ? file.lastModified : 0,
    });
  }

  const largestEntries = [...entries]
    .sort((a, b) => b.sizeBytes - a.sizeBytes)
    .slice(0, 6);
  const recentEntries = [...entries]
    .sort((a, b) => b.lastModified - a.lastModified)
    .slice(0, 6);

  return {
    id: `devinv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    rootLabel: options.rootLabel.trim().slice(0, 120) || 'Dossier sélectionné',
    sourceMethod: options.sourceMethod,
    totalFiles: filePairs.length,
    totalFolders: folders.size,
    totalBytes,
    truncatedCount,
    categoryCounts,
    categoryBytes,
    entries,
    largestEntries,
    recentEntries,
    createdAt: Date.now(),
  };
}

interface DirectoryHandleLike {
  name: string;
  values: () => AsyncIterable<{
    kind: 'file' | 'directory';
    name: string;
    getFile?: () => Promise<File>;
    values?: () => AsyncIterable<unknown>;
  }>;
}

export async function pickDeviceDirectoryInventory(): Promise<DeviceInventorySnapshot | null> {
  const picker = (
    window as unknown as {
      showDirectoryPicker?: (opts?: { mode?: 'read' }) => Promise<DirectoryHandleLike>;
    }
  ).showDirectoryPicker;
  if (typeof picker !== 'function') {
    throw new Error('directory_picker_unsupported');
  }
  const rootHandle = await picker({ mode: 'read' });
  const collected: Array<{ file: File; relativePath: string }> = [];

  const walk = async (dir: DirectoryHandleLike, prefix: string, depth: number) => {
    if (depth > MAX_DIRECTORY_DEPTH || collected.length >= MAX_INDEXED_FILES + 500) {
      return;
    }
    for await (const handle of dir.values()) {
      if (collected.length >= MAX_INDEXED_FILES + 500) break;
      const rel = prefix ? `${prefix}/${handle.name}` : handle.name;
      if (handle.kind === 'file' && typeof handle.getFile === 'function') {
        try {
          const file = await handle.getFile();
          collected.push({ file, relativePath: rel });
        } catch {
          // skip unreadable/protected file silently
        }
      } else if (handle.kind === 'directory' && typeof handle.values === 'function') {
        // Avoid walking huge system/dependency caches unless explicitly selected at root
        if (handle.name === 'node_modules' || handle.name === '.git') continue;
        await walk(handle as DirectoryHandleLike, rel, depth + 1);
      }
    }
  };

  await walk(rootHandle, rootHandle.name, 0);
  return buildDeviceInventoryFromFiles(collected, {
    rootLabel: rootHandle.name || 'Dossier autorisé',
    sourceMethod: 'directory_picker',
  });
}

export interface LocalFilePreviewResult {
  kind: 'text' | 'image' | 'binary';
  name: string;
  sizeBytes: number;
  mimeType: string;
  textContent?: string;
  truncated?: boolean;
  objectUrl?: string;
}

export async function readLocalDeviceFilePreview(
  entry: DeviceInventoryEntry
): Promise<LocalFilePreviewResult> {
  const file = localDeviceFiles.get(entry.id);
  if (!file) {
    throw new Error(
      'Ce fichier n’est plus disponible en mémoire. Relancez la sélection du dossier ou du fichier.'
    );
  }
  if (
    entry.category === 'image' &&
    entry.extension !== 'svg' &&
    entry.mimeType.startsWith('image/') &&
    file.size <= 15 * 1024 * 1024
  ) {
    return {
      kind: 'image',
      name: entry.name,
      sizeBytes: file.size,
      mimeType: file.type || 'image/*',
      objectUrl: URL.createObjectURL(file),
    };
  }
  const isText =
    TEXT_PREVIEW_EXTS.has(entry.extension) ||
    entry.mimeType.startsWith('text/') ||
    entry.mimeType === 'application/json';
  if (isText) {
    const truncated = file.size > MAX_TEXT_PREVIEW_BYTES;
    const slice = truncated ? file.slice(0, MAX_TEXT_PREVIEW_BYTES) : file;
    const textContent = await slice.text();
    return {
      kind: 'text',
      name: entry.name,
      sizeBytes: file.size,
      mimeType: file.type || 'text/plain',
      textContent,
      truncated,
    };
  }
  return {
    kind: 'binary',
    name: entry.name,
    sizeBytes: file.size,
    mimeType: file.type || 'application/octet-stream',
  };
}

export async function downloadSelectedDeviceFilesAsZip(
  entries: DeviceInventoryEntry[],
  archiveBaseName = 'extraction-appareil'
): Promise<{ fileCount: number; totalBytes: number }> {
  const zip = new JSZip();
  let totalBytes = 0;
  let fileCount = 0;
  const manifest: Array<{ path: string; sizeBytes: number; category: string }> = [];

  for (const entry of entries) {
    const file = localDeviceFiles.get(entry.id);
    if (!file) continue;
    if (totalBytes + file.size > MAX_LOCAL_ZIP_BYTES) {
      break;
    }
    const safePath = sanitizeRelativePath(entry.relativePath, entry.name);
    zip.file(safePath, file);
    totalBytes += file.size;
    fileCount += 1;
    manifest.push({
      path: safePath,
      sizeBytes: file.size,
      category: entry.category,
    });
  }

  if (fileCount === 0) {
    throw new Error(
      'Aucun fichier sélectionné n’a pu être ajouté à l’archive (limite 60 Mo).'
    );
  }

  zip.file(
    'INVENTAIRE_SELECTION.json',
    JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        fileCount,
        totalBytes,
        files: manifest,
      },
      null,
      2
    )
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const safeName = archiveBaseName
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'extraction-appareil';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return { fileCount, totalBytes };
}
