import path from 'node:path';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import type { SharedItemKind } from '../src/types/sora.ts';

export interface SupportedUploadDescriptor {
  kind: 'image' | 'video' | 'document' | 'archive';
  shareKind: SharedItemKind;
  mimeType: string;
  extension: string;
  label: string;
}

export interface ParsedUploadResult {
  kind: 'image' | 'video' | 'document' | 'archive';
  fileExtension: string;
  label: string;
  summary: string;
  extractedText: string;
  entryCount?: number;
  entriesPreview?: string[];
}

const MIME_MAP: Record<string, SupportedUploadDescriptor> = {
  'image/png': {
    kind: 'image',
    shareKind: 'image',
    mimeType: 'image/png',
    extension: 'png',
    label: 'Image PNG',
  },
  'image/jpeg': {
    kind: 'image',
    shareKind: 'image',
    mimeType: 'image/jpeg',
    extension: 'jpg',
    label: 'Image JPEG',
  },
  'image/webp': {
    kind: 'image',
    shareKind: 'image',
    mimeType: 'image/webp',
    extension: 'webp',
    label: 'Image WebP',
  },
  'image/gif': {
    kind: 'image',
    shareKind: 'image',
    mimeType: 'image/gif',
    extension: 'gif',
    label: 'Image GIF',
  },
  'video/mp4': {
    kind: 'video',
    shareKind: 'video',
    mimeType: 'video/mp4',
    extension: 'mp4',
    label: 'Vidéo MP4',
  },
  'video/webm': {
    kind: 'video',
    shareKind: 'video',
    mimeType: 'video/webm',
    extension: 'webm',
    label: 'Vidéo WebM',
  },
  'video/quicktime': {
    kind: 'video',
    shareKind: 'video',
    mimeType: 'video/quicktime',
    extension: 'mov',
    label: 'Vidéo MOV',
  },
  'application/pdf': {
    kind: 'document',
    shareKind: 'document',
    mimeType: 'application/pdf',
    extension: 'pdf',
    label: 'Document PDF',
  },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    kind: 'document',
    shareKind: 'document',
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    extension: 'docx',
    label: 'Document Word (.docx)',
  },
  'application/msword': {
    kind: 'document',
    shareKind: 'document',
    mimeType: 'application/msword',
    extension: 'doc',
    label: 'Document Word (.doc)',
  },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': {
    kind: 'document',
    shareKind: 'document',
    mimeType:
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    extension: 'pptx',
    label: 'Présentation PowerPoint (.pptx)',
  },
  'application/vnd.ms-powerpoint': {
    kind: 'document',
    shareKind: 'document',
    mimeType: 'application/vnd.ms-powerpoint',
    extension: 'ppt',
    label: 'Présentation PowerPoint (.ppt)',
  },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
    kind: 'document',
    shareKind: 'document',
    mimeType:
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    extension: 'xlsx',
    label: 'Classeur Excel (.xlsx)',
  },
  'application/vnd.ms-excel': {
    kind: 'document',
    shareKind: 'document',
    mimeType: 'application/vnd.ms-excel',
    extension: 'xls',
    label: 'Classeur Excel (.xls)',
  },
  'text/csv': {
    kind: 'document',
    shareKind: 'document',
    mimeType: 'text/csv',
    extension: 'csv',
    label: 'Tableau CSV',
  },
  'application/csv': {
    kind: 'document',
    shareKind: 'document',
    mimeType: 'text/csv',
    extension: 'csv',
    label: 'Tableau CSV',
  },
  'application/zip': {
    kind: 'archive',
    shareKind: 'archive',
    mimeType: 'application/zip',
    extension: 'zip',
    label: 'Dossier compressé ZIP',
  },
  'application/x-zip-compressed': {
    kind: 'archive',
    shareKind: 'archive',
    mimeType: 'application/zip',
    extension: 'zip',
    label: 'Dossier compressé ZIP',
  },
  'multipart/x-zip': {
    kind: 'archive',
    shareKind: 'archive',
    mimeType: 'application/zip',
    extension: 'zip',
    label: 'Dossier compressé ZIP',
  },
};

const EXT_TO_CANONICAL_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.pdf': 'application/pdf',
  '.docx':
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.doc': 'application/msword',
  '.pptx':
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls': 'application/vnd.ms-excel',
  '.csv': 'text/csv',
  '.zip': 'application/zip',
};

export function resolveSupportedUploadFile(
  originalName: string,
  rawMimeType: string
): SupportedUploadDescriptor | null {
  const normalizedMime = rawMimeType.split(';')[0].trim().toLowerCase();
  const ext = path.extname(originalName || '').toLowerCase();

  // Prioritize known extension when browsers send generic MIME types
  if (ext && EXT_TO_CANONICAL_MIME[ext]) {
    const canonical = EXT_TO_CANONICAL_MIME[ext];
    if (
      normalizedMime === 'application/octet-stream' ||
      normalizedMime === 'application/binary' ||
      normalizedMime === '' ||
      MIME_MAP[normalizedMime]
    ) {
      return MIME_MAP[canonical] ?? null;
    }
  }

  return MIME_MAP[normalizedMime] ?? null;
}

const MAX_ZIP_ENTRIES = 160;
const MAX_ZIP_SINGLE_FILE_BYTES = 512 * 1024;
const MAX_ZIP_TOTAL_SCAN_BYTES = 12 * 1024 * 1024;
const MAX_EXTRACTED_CHARS = 24000;

function isSafeZipEntryPath(entryName: string): boolean {
  if (!entryName || entryName.includes('\0')) return false;
  if (entryName.startsWith('/') || entryName.startsWith('\\')) return false;
  if (/^[a-zA-Z]:/.test(entryName)) return false;
  const parts = entryName.split(/[\\/]+/);
  return !parts.some((seg) => seg === '..');
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    });
}

function extractTextFromXmlParagraphs(xml: string, paragraphTag: string): string {
  const withBreaks = xml
    .replace(new RegExp(`</${paragraphTag}>`, 'g'), '\n')
    .replace(/<w:br\b[^>]*\/?>/g, '\n')
    .replace(/<a:br\b[^>]*\/?>/g, '\n')
    .replace(/<\/w:tc>/g, ' | ')
    .replace(/<\/w:tr>/g, '\n')
    .replace(/<w:tab\b[^>]*\/?>/g, '\t')
    .replace(/<[^>]+>/g, '');

  return decodeXmlEntities(withBreaks)
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .join('\n');
}

async function loadZipSafely(buffer: Buffer): Promise<{
  zip: JSZip;
  safeFiles: Array<{ name: string; entry: JSZip.JSZipObject }>;
  totalEntries: number;
}> {
  const zip = await JSZip.loadAsync(buffer);
  const safeFiles: Array<{ name: string; entry: JSZip.JSZipObject }> = [];
  let totalEntries = 0;

  for (const [name, entry] of Object.entries(zip.files)) {
    const unsafeOrig = (
      entry as unknown as { unsafeOriginalName?: string }
    ).unsafeOriginalName;
    if (
      !isSafeZipEntryPath(name) ||
      (typeof unsafeOrig === 'string' && !isSafeZipEntryPath(unsafeOrig))
    ) {
      continue;
    }
    if (entry.dir) continue;
    totalEntries += 1;
    if (safeFiles.length < MAX_ZIP_ENTRIES) {
      safeFiles.push({ name, entry });
    }
  }

  return { zip, safeFiles, totalEntries };
}

async function readZipEntryTextBounded(
  entry: JSZip.JSZipObject,
  maxBytes: number
): Promise<string | null> {
  const buf = await entry.async('nodebuffer');
  if (buf.length > maxBytes) {
    return buf.subarray(0, maxBytes).toString('utf8');
  }
  return buf.toString('utf8');
}

async function parseDocxBuffer(buffer: Buffer): Promise<ParsedUploadResult> {
  const { zip, safeFiles } = await loadZipSafely(buffer);
  const sections: string[] = [];

  const mainDoc = zip.file('word/document.xml');
  if (mainDoc) {
    const xml = await readZipEntryTextBounded(mainDoc, 4 * 1024 * 1024);
    if (xml) {
      const text = extractTextFromXmlParagraphs(xml, 'w:p');
      if (text) sections.push(text);
    }
  }

  const extraXmlNames = safeFiles
    .map((f) => f.name)
    .filter(
      (n) =>
        /^word\/(header|footer|footnotes|endnotes|comments)\d*\.xml$/i.test(n)
    )
    .sort()
    .slice(0, 8);

  for (const name of extraXmlNames) {
    const f = zip.file(name);
    if (!f) continue;
    const xml = await readZipEntryTextBounded(f, 512 * 1024);
    if (!xml) continue;
    const text = extractTextFromXmlParagraphs(xml, 'w:p');
    if (text) {
      sections.push(`[${path.basename(name, '.xml')}]\n${text}`);
    }
  }

  const fullText = sections.join('\n\n').slice(0, MAX_EXTRACTED_CHARS);
  const paragraphCount = fullText ? fullText.split('\n').length : 0;
  return {
    kind: 'document',
    fileExtension: 'docx',
    label: 'Document Word (.docx)',
    summary:
      paragraphCount > 0
        ? `Document Word · ${paragraphCount} paragraphes extraits`
        : 'Document Word (.docx) sans texte détecté',
    extractedText: fullText,
  };
}

async function parsePptxBuffer(buffer: Buffer): Promise<ParsedUploadResult> {
  const { zip, safeFiles } = await loadZipSafely(buffer);

  const slideEntries = safeFiles
    .filter((f) => /^ppt\/slides\/slide(\d+)\.xml$/i.test(f.name))
    .sort((a, b) => {
      const numA = Number(a.name.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      const numB = Number(b.name.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      return numA - numB;
    });

  const blocks: string[] = [];
  for (const s of slideEntries.slice(0, 60)) {
    const num = s.name.match(/slide(\d+)\.xml/i)?.[1] ?? '?';
    const xml = await readZipEntryTextBounded(s.entry, 512 * 1024);
    const slideText = xml ? extractTextFromXmlParagraphs(xml, 'a:p') : '';

    let notesText = '';
    const notesFile = zip.file(`ppt/notesSlides/notesSlide${num}.xml`);
    if (notesFile) {
      const notesXml = await readZipEntryTextBounded(notesFile, 256 * 1024);
      notesText = notesXml ? extractTextFromXmlParagraphs(notesXml, 'a:p') : '';
    }

    const lines = [`=== Diapositive ${num} ===`, slideText || '(Diapositive sans texte visible)'];
    if (notesText) {
      lines.push(`[Notes d’orateur] : ${notesText}`);
    }
    blocks.push(lines.join('\n'));
  }

  const fullText = blocks.join('\n\n').slice(0, MAX_EXTRACTED_CHARS);
  return {
    kind: 'document',
    fileExtension: 'pptx',
    label: 'Présentation PowerPoint (.pptx)',
    summary: `Présentation PowerPoint · ${slideEntries.length} diapositive${
      slideEntries.length > 1 ? 's' : ''
    }`,
    extractedText: fullText,
    entryCount: slideEntries.length,
  };
}

const MAX_SPREADSHEET_BYTES = 4 * 1024 * 1024;
const UNSAFE_PROP_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function parseSpreadsheetBuffer(
  buffer: Buffer,
  ext: 'xlsx' | 'xls' | 'csv'
): ParsedUploadResult {
  if (buffer.length > MAX_SPREADSHEET_BYTES) {
    throw new Error('Tableur trop volumineux pour l’analyse directe (max 4 Mo).');
  }
  const workbook = XLSX.read(buffer, {
    type: 'buffer',
    cellDates: true,
    dense: true,
    sheetRows: 300,
    cellFormula: false,
    cellHTML: false,
    cellStyles: false,
    WTF: false,
  });

  const sheetNames = workbook.SheetNames.filter(
    (name) => typeof name === 'string' && !UNSAFE_PROP_KEYS.has(name)
  ).slice(0, 15);
  const sheetBlocks: string[] = [];

  for (const sheetName of sheetNames) {
    if (!Object.prototype.hasOwnProperty.call(workbook.Sheets, sheetName)) {
      continue;
    }
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      blankrows: false,
    });
    const limitedRows = rows.slice(0, 120);
    const formattedRows = limitedRows.map((row) =>
      (Array.isArray(row) ? row : [])
        .slice(0, 24)
        .map((cell) => {
          if (cell instanceof Date) {
            return cell.toISOString().slice(0, 10);
          }
          return String(cell ?? '').replace(/\s+/g, ' ').trim();
        })
        .join(' | ')
    );

    sheetBlocks.push(
      `=== Feuille : ${sheetName} (${rows.length} lignes) ===\n${
        formattedRows.join('\n') || '(Feuille vide)'
      }`
    );
  }

  const fullText = sheetBlocks.join('\n\n').slice(0, MAX_EXTRACTED_CHARS);
  return {
    kind: 'document',
    fileExtension: ext,
    label:
      ext === 'csv'
        ? 'Tableau CSV'
        : ext === 'xls'
        ? 'Classeur Excel (.xls)'
        : 'Classeur Excel (.xlsx)',
    summary: `${
      ext === 'csv' ? 'Tableau CSV' : 'Classeur Excel'
    } · ${sheetNames.length} feuille${sheetNames.length > 1 ? 's' : ''} (${sheetNames.join(', ')})`,
    extractedText: fullText,
    entryCount: sheetNames.length,
    entriesPreview: sheetNames,
  };
}

function extractLegacyBinaryReadableText(buffer: Buffer): string {
  const utf8Runs = buffer
    .toString('latin1')
    .match(/[A-Za-zÀ-ÖØ-öø-ÿ0-9 ,.;:!?'"()\-/@\n\t]{6,}/g);
  const cleaned = (utf8Runs ?? [])
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 6 && !/^[\x00-\x1f]+$/.test(s))
    .slice(0, 200)
    .join('\n');
  return cleaned.slice(0, MAX_EXTRACTED_CHARS);
}

const TEXT_CODE_EXTS = new Set([
  '.txt',
  '.md',
  '.markdown',
  '.json',
  '.jsonc',
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.py',
  '.go',
  '.rs',
  '.java',
  '.kt',
  '.swift',
  '.dart',
  '.php',
  '.rb',
  '.c',
  '.h',
  '.cpp',
  '.hpp',
  '.cs',
  '.sql',
  '.html',
  '.htm',
  '.css',
  '.scss',
  '.svg',
  '.xml',
  '.yaml',
  '.yml',
  '.toml',
  '.ini',
  '.env.example',
  '.sh',
  '.dockerfile',
  '.csv',
]);

function isReadableArchiveEntry(entryPath: string): boolean {
  const lower = entryPath.toLowerCase();
  if (
    lower.includes('node_modules/') ||
    lower.includes('.git/') ||
    lower.includes('dist/') ||
    lower.includes('build/') ||
    lower.includes('__pycache__/')
  ) {
    return false;
  }
  const base = path.posix.basename(lower);
  if (
    base === 'dockerfile' ||
    base === 'makefile' ||
    base === 'readme' ||
    base === 'license'
  ) {
    return true;
  }
  const ext = path.posix.extname(lower);
  return TEXT_CODE_EXTS.has(ext);
}

async function parseZipArchiveBuffer(buffer: Buffer): Promise<ParsedUploadResult> {
  const { safeFiles, totalEntries } = await loadZipSafely(buffer);
  const allNames = safeFiles.map((f) => f.name);
  const preview = allNames.slice(0, 25);

  const outputParts: string[] = [
    `Archive ZIP contenant ${totalEntries} fichier(s) (hors dossiers).`,
    '',
    'Arborescence des fichiers :',
    ...allNames.slice(0, 120).map((n) => `- ${n}`),
  ];

  let scannedBytes = 0;
  let remainingChars = MAX_EXTRACTED_CHARS - outputParts.join('\n').length;

  for (const item of safeFiles) {
    if (remainingChars <= 600 || scannedBytes >= MAX_ZIP_TOTAL_SCAN_BYTES) {
      break;
    }
    const lower = item.name.toLowerCase();
    if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv')) {
      try {
        const buf = await item.entry.async('nodebuffer');
        if (buf.length <= MAX_ZIP_SINGLE_FILE_BYTES) {
          scannedBytes += buf.length;
          const parsed = parseSpreadsheetBuffer(
            buf,
            lower.endsWith('.csv') ? 'csv' : lower.endsWith('.xls') ? 'xls' : 'xlsx'
          );
          const snippet = `\n--- Fichier : ${item.name} (${parsed.summary}) ---\n${parsed.extractedText.slice(0, 2500)}`;
          if (snippet.length <= remainingChars) {
            outputParts.push(snippet);
            remainingChars -= snippet.length;
          }
        }
      } catch {
        // skip unreadable nested sheet
      }
      continue;
    }

    if (lower.endsWith('.docx')) {
      try {
        const buf = await item.entry.async('nodebuffer');
        if (buf.length <= MAX_ZIP_SINGLE_FILE_BYTES) {
          scannedBytes += buf.length;
          const parsed = await parseDocxBuffer(buf);
          const snippet = `\n--- Fichier : ${item.name} ---\n${parsed.extractedText.slice(0, 2500)}`;
          if (snippet.length <= remainingChars) {
            outputParts.push(snippet);
            remainingChars -= snippet.length;
          }
        }
      } catch {
        // skip unreadable nested docx
      }
      continue;
    }

    if (lower.endsWith('.pptx')) {
      try {
        const buf = await item.entry.async('nodebuffer');
        if (buf.length <= MAX_ZIP_SINGLE_FILE_BYTES) {
          scannedBytes += buf.length;
          const parsed = await parsePptxBuffer(buf);
          const snippet = `\n--- Fichier : ${item.name} ---\n${parsed.extractedText.slice(0, 2500)}`;
          if (snippet.length <= remainingChars) {
            outputParts.push(snippet);
            remainingChars -= snippet.length;
          }
        }
      } catch {
        // skip unreadable nested pptx
      }
      continue;
    }

    if (!isReadableArchiveEntry(item.name)) continue;

    try {
      const buf = await item.entry.async('nodebuffer');
      if (buf.length === 0 || buf.length > MAX_ZIP_SINGLE_FILE_BYTES) continue;
      // Skip binary files containing null bytes
      if (buf.subarray(0, 512).includes(0)) continue;
      scannedBytes += buf.length;

      const text = buf.toString('utf8').slice(0, 4000);
      const snippet = `\n--- Fichier : ${item.name} ---\n${text}`;
      if (snippet.length <= remainingChars) {
        outputParts.push(snippet);
        remainingChars -= snippet.length;
      }
    } catch {
      // skip unreadable entry
    }
  }

  return {
    kind: 'archive',
    fileExtension: 'zip',
    label: 'Dossier compressé ZIP',
    summary: `Archive ZIP · ${totalEntries} fichier${
      totalEntries > 1 ? 's' : ''
    }`,
    extractedText: outputParts.join('\n').slice(0, MAX_EXTRACTED_CHARS),
    entryCount: totalEntries,
    entriesPreview: preview,
  };
}

export async function parseUploadedDocumentOrArchive(
  buffer: Buffer,
  descriptor: SupportedUploadDescriptor
): Promise<ParsedUploadResult> {
  if (descriptor.kind === 'image' || descriptor.kind === 'video') {
    return {
      kind: descriptor.kind,
      fileExtension: descriptor.extension,
      label: descriptor.label,
      summary: descriptor.label,
      extractedText: '',
    };
  }

  try {
    if (descriptor.extension === 'docx') {
      return await parseDocxBuffer(buffer);
    }
    if (descriptor.extension === 'pptx') {
      return await parsePptxBuffer(buffer);
    }
    if (
      descriptor.extension === 'xlsx' ||
      descriptor.extension === 'xls' ||
      descriptor.extension === 'csv'
    ) {
      return parseSpreadsheetBuffer(buffer, descriptor.extension);
    }
    if (descriptor.extension === 'zip') {
      return await parseZipArchiveBuffer(buffer);
    }
    if (descriptor.extension === 'pdf') {
      return {
        kind: 'document',
        fileExtension: 'pdf',
        label: 'Document PDF',
        summary: `Document PDF · ${Math.max(1, Math.round(buffer.length / 1024))} Ko`,
        extractedText: '',
      };
    }
    // Legacy .doc / .ppt best-effort fallback
    const legacyText = extractLegacyBinaryReadableText(buffer);
    return {
      kind: 'document',
      fileExtension: descriptor.extension,
      label: descriptor.label,
      summary: `${descriptor.label} · texte extrait`,
      extractedText:
        legacyText ||
        `(${descriptor.label} reçu, contenu binaire hérité limité — convertissez en .${descriptor.extension}x ou .pdf pour une lecture complète.)`,
    };
  } catch (err) {
    console.warn(`Parse fallback for ${descriptor.extension}:`, err);
    return {
      kind: descriptor.kind,
      fileExtension: descriptor.extension,
      label: descriptor.label,
      summary: descriptor.label,
      extractedText: '',
    };
  }
}
