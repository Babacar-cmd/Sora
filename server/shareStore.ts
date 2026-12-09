import fs from 'node:fs';
import path from 'node:path';
import type {
  PresentationFormat,
  PresentationSlide,
  SharedItemKind,
  SharedResource,
} from '../src/types/sora.ts';
import {
  generatePdfPresentation,
  generatePowerPointPresentation,
  generateWordDocument,
  normalizePresentationSpec,
} from './presentationTools.ts';

const SHARES_DIR = path.resolve(process.cwd(), 'data', 'shares');
const INDEX_PATH = path.resolve(SHARES_DIR, 'index.json');

interface StoredShareRecord extends SharedResource {
  files: Record<string, string>; // key: 'default' | 'pdf' | 'docx' | 'pptx', value: relative filename inside SHARES_DIR
  slides?: PresentationSlide[];
}

fs.mkdirSync(SHARES_DIR, { recursive: true });

const records = new Map<string, StoredShareRecord>();

function loadIndexFromDisk() {
  try {
    if (!fs.existsSync(INDEX_PATH)) return;
    const raw = fs.readFileSync(INDEX_PATH, 'utf8');
    const parsed = JSON.parse(raw) as StoredShareRecord[];
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item?.id && item?.slug) {
          records.set(item.id, item);
        }
      }
    }
  } catch {
    // Ignore corrupted index on boot
  }
}

function persistIndexToDisk() {
  try {
    const arr = Array.from(records.values()).sort(
      (a, b) => b.updatedAt - a.updatedAt
    );
    fs.writeFileSync(INDEX_PATH, JSON.stringify(arr, null, 2), 'utf8');
  } catch {
    // Best-effort disk persistence
  }
}

loadIndexFromDisk();

function safeResolveShareFile(filename: string): string | null {
  const base = path.basename(filename);
  const resolved = path.resolve(SHARES_DIR, base);
  if (!resolved.startsWith(SHARES_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

export function normalizeSlug(raw: string): string {
  const ascii = raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 56);
  return ascii.length >= 3 ? ascii : `sora-${Math.random().toString(36).slice(2, 8)}`;
}

function makeUniqueSlug(desired: string, excludeId?: string): string {
  const base = normalizeSlug(desired);
  const used = new Set(
    Array.from(records.values())
      .filter((r) => r.id !== excludeId)
      .map((r) => r.slug)
  );
  if (!used.has(base)) return base;
  for (let i = 2; i < 1000; i++) {
    const candidate = `${base.slice(0, 48)}-${i}`;
    if (!used.has(candidate)) return candidate;
  }
  return `${base.slice(0, 44)}-${Date.now().toString(36)}`;
}

function toPublicResource(rec: StoredShareRecord): SharedResource {
  return {
    id: rec.id,
    slug: rec.slug,
    kind: rec.kind,
    title: rec.title,
    subtitle: rec.subtitle,
    mimeType: rec.mimeType,
    sizeBytes: rec.sizeBytes,
    publicUrl: `/share/${rec.slug}`,
    rawUrl: `/api/shares/${rec.id}/file`,
    formats: rec.formats,
    slideCount: rec.slideCount,
    isPublic: rec.isPublic,
    createdBy: rec.createdBy,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
  };
}

function mimeToExt(mime: string): string {
  const map: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'image/svg+xml': 'svg',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
  };
  return map[mime] ?? 'bin';
}

export function sanitizeSvgMarkup(rawSvg: string): string {
  let clean = rawSvg.trim();
  // Strip script, foreignObject, iframe, object, embed tags and on* handlers
  clean = clean.replace(/<script[\s\S]*?<\/script>/gi, '');
  clean = clean.replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '');
  clean = clean.replace(/<(iframe|object|embed|link|meta)[^>]*>[\s\S]*?<\/\1>/gi, '');
  clean = clean.replace(/<(iframe|object|embed|link|meta)[^>]*\/?>/gi, '');
  clean = clean.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  clean = clean.replace(/(?:href|xlink:href)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '');
  if (!/^<svg[\s>]/i.test(clean)) {
    clean = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="800" height="450">${clean}</svg>`;
  }
  return clean;
}

export function createUploadShare(options: {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  title?: string;
  createdBy?: 'user' | 'sora';
}): SharedResource {
  const id = `shr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const kind: SharedItemKind = options.mimeType.startsWith('video/')
    ? 'video'
    : 'image';
  const ext = mimeToExt(options.mimeType);
  const filename = `${id}.${ext}`;
  const fullPath = safeResolveShareFile(filename);
  if (!fullPath) {
    throw new Error('Chemin de fichier invalide.');
  }
  fs.writeFileSync(fullPath, options.buffer);

  const cleanTitle =
    options.title?.trim() ||
    path.basename(options.originalName, path.extname(options.originalName)) ||
    (kind === 'video' ? 'Vidéo partagée' : 'Image partagée');
  const slug = makeUniqueSlug(cleanTitle);
  const now = Date.now();

  const rec: StoredShareRecord = {
    id,
    slug,
    kind,
    title: cleanTitle.slice(0, 140),
    mimeType: options.mimeType,
    sizeBytes: options.buffer.length,
    publicUrl: `/share/${slug}`,
    rawUrl: `/api/shares/${id}/file`,
    isPublic: true,
    createdBy: options.createdBy ?? 'user',
    createdAt: now,
    updatedAt: now,
    files: { default: filename },
  };
  records.set(id, rec);
  persistIndexToDisk();
  return toPublicResource(rec);
}

export function createSvgIllustrationShare(options: {
  title: string;
  subtitle?: string;
  customSlug?: string;
  svgCode: string;
}): SharedResource {
  const id = `shr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const sanitized = sanitizeSvgMarkup(options.svgCode);
  const buf = Buffer.from(sanitized, 'utf8');
  const filename = `${id}.svg`;
  const fullPath = safeResolveShareFile(filename);
  if (!fullPath) {
    throw new Error('Chemin de fichier invalide.');
  }
  fs.writeFileSync(fullPath, buf);

  const cleanTitle = options.title.trim().slice(0, 140) || 'Illustration Sora';
  const slug = makeUniqueSlug(options.customSlug || cleanTitle);
  const now = Date.now();

  const rec: StoredShareRecord = {
    id,
    slug,
    kind: 'illustration',
    title: cleanTitle,
    subtitle: options.subtitle?.trim().slice(0, 220) || undefined,
    mimeType: 'image/svg+xml',
    sizeBytes: buf.length,
    publicUrl: `/share/${slug}`,
    rawUrl: `/api/shares/${id}/file`,
    isPublic: true,
    createdBy: 'sora',
    createdAt: now,
    updatedAt: now,
    files: { default: filename },
  };
  records.set(id, rec);
  persistIndexToDisk();
  return toPublicResource(rec);
}

export async function createPresentationShare(options: {
  title: string;
  subtitle?: string;
  customSlug?: string;
  slides: PresentationSlide[];
}): Promise<{ resource: SharedResource; slides: PresentationSlide[] }> {
  const spec = normalizePresentationSpec({
    title: options.title,
    subtitle: options.subtitle,
    slides: options.slides,
  });

  const [pdfBuf, docxBuf, pptxBuf] = await Promise.all([
    generatePdfPresentation(spec),
    generateWordDocument(spec),
    generatePowerPointPresentation(spec),
  ]);

  const id = `shr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const pdfFile = `${id}.pdf`;
  const docxFile = `${id}.docx`;
  const pptxFile = `${id}.pptx`;

  const pPdf = safeResolveShareFile(pdfFile);
  const pDocx = safeResolveShareFile(docxFile);
  const pPptx = safeResolveShareFile(pptxFile);
  if (!pPdf || !pDocx || !pPptx) {
    throw new Error('Chemin de présentation invalide.');
  }

  fs.writeFileSync(pPdf, pdfBuf);
  fs.writeFileSync(pDocx, docxBuf);
  fs.writeFileSync(pPptx, pptxBuf);

  const slug = makeUniqueSlug(options.customSlug || spec.title);
  const now = Date.now();

  const rec: StoredShareRecord = {
    id,
    slug,
    kind: 'presentation',
    title: spec.title,
    subtitle: spec.subtitle,
    mimeType: 'application/pdf',
    sizeBytes: pdfBuf.length + docxBuf.length + pptxBuf.length,
    publicUrl: `/share/${slug}`,
    rawUrl: `/api/shares/${id}/file`,
    formats: ['pdf', 'docx', 'pptx'],
    slideCount: spec.slides.length,
    isPublic: true,
    createdBy: 'sora',
    createdAt: now,
    updatedAt: now,
    files: {
      default: pdfFile,
      pdf: pdfFile,
      docx: docxFile,
      pptx: pptxFile,
    },
    slides: spec.slides,
  };

  records.set(id, rec);
  persistIndexToDisk();
  return { resource: toPublicResource(rec), slides: spec.slides };
}

export function listShares(): SharedResource[] {
  return Array.from(records.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map(toPublicResource);
}

export function findShareByIdOrSlug(
  idOrSlug: string
): { resource: SharedResource; slides?: PresentationSlide[] } | null {
  const clean = idOrSlug.trim();
  const byId = records.get(clean);
  if (byId) {
    return { resource: toPublicResource(byId), slides: byId.slides };
  }
  for (const rec of records.values()) {
    if (rec.slug === clean) {
      return { resource: toPublicResource(rec), slides: rec.slides };
    }
  }
  return null;
}

export function readShareFileBuffer(
  idOrSlug: string,
  format?: PresentationFormat
): {
  buffer: Buffer;
  mimeType: string;
  filename: string;
  resource: SharedResource;
} | null {
  const found = findShareByIdOrSlug(idOrSlug);
  if (!found) return null;
  const rec = records.get(found.resource.id);
  if (!rec) return null;

  const key = format && rec.files[format] ? format : 'default';
  const rel = rec.files[key];
  if (!rel) return null;

  const fullPath = safeResolveShareFile(rel);
  if (!fullPath || !fs.existsSync(fullPath)) return null;

  const buffer = fs.readFileSync(fullPath);
  let mimeType = rec.mimeType;
  let ext = path.extname(rel).slice(1) || 'bin';

  if (key === 'pdf') {
    mimeType = 'application/pdf';
    ext = 'pdf';
  } else if (key === 'docx') {
    mimeType =
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    ext = 'docx';
  } else if (key === 'pptx') {
    mimeType =
      'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    ext = 'pptx';
  }

  return {
    buffer,
    mimeType,
    filename: `${rec.slug}.${ext}`,
    resource: toPublicResource(rec),
  };
}

export function updateSharePublicLink(options: {
  idOrSlug: string;
  newSlug?: string;
  isPublic?: boolean;
  newTitle?: string;
}):
  | { ok: true; resource: SharedResource; previousSlug: string }
  | { ok: false; error: string } {
  const found = findShareByIdOrSlug(options.idOrSlug);
  if (!found) {
    return { ok: false, error: 'Ressource partagée introuvable.' };
  }
  const rec = records.get(found.resource.id);
  if (!rec) {
    return { ok: false, error: 'Ressource partagée introuvable.' };
  }

  const previousSlug = rec.slug;

  if (typeof options.newSlug === 'string' && options.newSlug.trim()) {
    const requested = normalizeSlug(options.newSlug);
    const conflict = Array.from(records.values()).find(
      (r) => r.id !== rec.id && r.slug === requested
    );
    rec.slug = conflict ? makeUniqueSlug(requested, rec.id) : requested;
    rec.publicUrl = `/share/${rec.slug}`;
  }

  if (typeof options.isPublic === 'boolean') {
    rec.isPublic = options.isPublic;
  }

  if (typeof options.newTitle === 'string' && options.newTitle.trim()) {
    rec.title = options.newTitle.trim().slice(0, 140);
  }

  rec.updatedAt = Date.now();
  records.set(rec.id, rec);
  persistIndexToDisk();

  return {
    ok: true,
    resource: toPublicResource(rec),
    previousSlug,
  };
}

export function deleteShare(id: string): boolean {
  const rec = records.get(id);
  if (!rec) return false;
  for (const rel of Object.values(rec.files)) {
    const fullPath = safeResolveShareFile(rel);
    if (fullPath && fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch {
        // ignore unlink errors
      }
    }
  }
  records.delete(id);
  persistIndexToDisk();
  return true;
}
