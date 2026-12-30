import crypto from 'node:crypto';

export interface ImageTechnicalMetadata {
  format: string;
  mimeType: string;
  byteSize: number;
  sha256: string;
  width?: number;
  height?: number;
  aspectRatio?: string;
  exifPresent: boolean;
  cameraMake?: string;
  cameraModel?: string;
  software?: string;
  dateTimeOriginal?: string;
  dateTimeModified?: string;
  orientation?: number;
  hasGpsData: boolean;
  hasXmpOrC2paHint: boolean;
  pngTextHints: string[];
}

function cleanAscii(raw: string, maxLen = 120): string {
  return raw
    .replace(/\0/g, '')
    .replace(/[\x01-\x1F\x7F]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function formatAspectRatio(width?: number, height?: number): string | undefined {
  if (!width || !height || width <= 0 || height <= 0) return undefined;
  const d = gcd(width, height);
  const rw = width / d;
  const rh = height / d;
  if (rw > 64 || rh > 64) {
    return `${(width / height).toFixed(2)}:1`;
  }
  return `${rw}:${rh}`;
}

function readU16(buf: Buffer, offset: number, littleEndian: boolean): number {
  return littleEndian ? buf.readUInt16LE(offset) : buf.readUInt16BE(offset);
}

function readU32(buf: Buffer, offset: number, littleEndian: boolean): number {
  return littleEndian ? buf.readUInt32LE(offset) : buf.readUInt32BE(offset);
}

function readTiffAscii(
  buf: Buffer,
  tiffStart: number,
  entryOffset: number,
  littleEndian: boolean,
  count: number
): string | undefined {
  if (count <= 0 || count > 512) return undefined;
  let valueOffset = entryOffset + 8;
  if (count > 4) {
    if (entryOffset + 12 > buf.length) return undefined;
    valueOffset = tiffStart + readU32(buf, entryOffset + 8, littleEndian);
  }
  if (valueOffset < 0 || valueOffset + count > buf.length) return undefined;
  const text = cleanAscii(buf.subarray(valueOffset, valueOffset + count).toString('latin1'));
  return text || undefined;
}

function parseIfd(
  buf: Buffer,
  tiffStart: number,
  ifdRelativeOffset: number,
  littleEndian: boolean,
  out: Partial<ImageTechnicalMetadata>,
  isExifSubIfd = false
): void {
  const ifdStart = tiffStart + ifdRelativeOffset;
  if (ifdRelativeOffset <= 0 || ifdStart + 2 > buf.length) return;
  const entryCount = readU16(buf, ifdStart, littleEndian);
  if (entryCount > 256) return;

  for (let i = 0; i < entryCount; i++) {
    const entryOffset = ifdStart + 2 + i * 12;
    if (entryOffset + 12 > buf.length) break;
    const tag = readU16(buf, entryOffset, littleEndian);
    const type = readU16(buf, entryOffset + 2, littleEndian);
    const count = readU32(buf, entryOffset + 4, littleEndian);

    if (!isExifSubIfd) {
      if (tag === 0x010f && type === 2) {
        out.cameraMake = readTiffAscii(buf, tiffStart, entryOffset, littleEndian, count);
      } else if (tag === 0x0110 && type === 2) {
        out.cameraModel = readTiffAscii(buf, tiffStart, entryOffset, littleEndian, count);
      } else if (tag === 0x0131 && type === 2) {
        out.software = readTiffAscii(buf, tiffStart, entryOffset, littleEndian, count);
      } else if (tag === 0x0132 && type === 2) {
        out.dateTimeModified = readTiffAscii(buf, tiffStart, entryOffset, littleEndian, count);
      } else if (tag === 0x0112 && type === 3 && count === 1) {
        out.orientation = readU16(buf, entryOffset + 8, littleEndian);
      } else if (tag === 0x8769 && type === 4) {
        const subOffset = readU32(buf, entryOffset + 8, littleEndian);
        parseIfd(buf, tiffStart, subOffset, littleEndian, out, true);
      } else if (tag === 0x8825 && type === 4) {
        out.hasGpsData = true;
      }
    } else {
      if (tag === 0x9003 && type === 2) {
        out.dateTimeOriginal = readTiffAscii(buf, tiffStart, entryOffset, littleEndian, count);
      }
    }
  }
}

function parseJpegInfo(buf: Buffer, out: ImageTechnicalMetadata): void {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return;
  let offset = 2;
  while (offset + 4 <= buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    offset += 2;
    if (marker === 0xd9 || marker === 0xda) break; // EOI or SOS
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > buf.length) break;
    const segLen = buf.readUInt16BE(offset);
    if (segLen < 2 || offset + segLen > buf.length) break;
    const segStart = offset + 2;

    // SOF0 / SOF1 / SOF2 dimensions
    if ((marker === 0xc0 || marker === 0xc1 || marker === 0xc2) && segLen >= 7) {
      out.height = buf.readUInt16BE(segStart + 1);
      out.width = buf.readUInt16BE(segStart + 3);
    }

    // APP1 (EXIF or XMP)
    if (marker === 0xe1 && segLen >= 8) {
      const header6 = buf.subarray(segStart, segStart + 6).toString('latin1');
      if (header6 === 'Exif\0\0') {
        out.exifPresent = true;
        const tiffStart = segStart + 6;
        if (tiffStart + 8 <= buf.length) {
          const endian = buf.subarray(tiffStart, tiffStart + 2).toString('latin1');
          const littleEndian = endian === 'II';
          if (littleEndian || endian === 'MM') {
            const firstIfd = readU32(buf, tiffStart + 4, littleEndian);
            parseIfd(buf, tiffStart, firstIfd, littleEndian, out, false);
          }
        }
      } else {
        const xmpProbe = buf
          .subarray(segStart, Math.min(segStart + 96, segStart + segLen - 2))
          .toString('latin1');
        if (xmpProbe.includes('http://ns.adobe.com/xap/') || xmpProbe.toLowerCase().includes('c2pa')) {
          out.hasXmpOrC2paHint = true;
        }
      }
    }

    // APP11 (often JUMBF/C2PA)
    if (marker === 0xeb) {
      const probe = buf
        .subarray(segStart, Math.min(segStart + 128, segStart + segLen - 2))
        .toString('latin1')
        .toLowerCase();
      if (probe.includes('c2pa') || probe.includes('jumb')) {
        out.hasXmpOrC2paHint = true;
      }
    }

    offset += segLen;
  }
}

function parsePngInfo(buf: Buffer, out: ImageTechnicalMetadata): void {
  const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIG)) return;
  let offset = 8;
  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('latin1');
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buf.length) break;

    if (type === 'IHDR' && length >= 8) {
      out.width = buf.readUInt32BE(dataStart);
      out.height = buf.readUInt32BE(dataStart + 4);
    } else if (type === 'tEXt' && length > 0 && length <= 4096) {
      const raw = buf.subarray(dataStart, dataEnd).toString('latin1');
      const nul = raw.indexOf('\0');
      if (nul > 0) {
        const key = cleanAscii(raw.slice(0, nul), 40);
        const val = cleanAscii(raw.slice(nul + 1), 100);
        if (key && val) {
          if (key.toLowerCase() === 'software' && !out.software) {
            out.software = val;
          }
          if (out.pngTextHints.length < 6) {
            out.pngTextHints.push(`${key}: ${val}`);
          }
          const combined = `${key} ${val}`.toLowerCase();
          if (combined.includes('c2pa') || combined.includes('xmp')) {
            out.hasXmpOrC2paHint = true;
          }
        }
      }
    } else if (type === 'iTXt' && length > 0 && length <= 8192) {
      const raw = buf.subarray(dataStart, Math.min(dataEnd, dataStart + 256)).toString('latin1').toLowerCase();
      if (raw.includes('xml:com.adobe.xmp') || raw.includes('c2pa')) {
        out.hasXmpOrC2paHint = true;
      }
    } else if (type === 'eXIf' && length >= 8) {
      out.exifPresent = true;
      const endian = buf.subarray(dataStart, dataStart + 2).toString('latin1');
      const littleEndian = endian === 'II';
      if (littleEndian || endian === 'MM') {
        const firstIfd = readU32(buf, dataStart + 4, littleEndian);
        parseIfd(buf, dataStart, firstIfd, littleEndian, out, false);
      }
    } else if (type === 'caBX') {
      out.hasXmpOrC2paHint = true;
    } else if (type === 'IEND') {
      break;
    }

    offset = dataEnd + 4;
  }
}

function parseGifInfo(buf: Buffer, out: ImageTechnicalMetadata): void {
  if (buf.length < 10) return;
  const sig = buf.subarray(0, 6).toString('latin1');
  if (sig === 'GIF87a' || sig === 'GIF89a') {
    out.width = buf.readUInt16LE(6);
    out.height = buf.readUInt16LE(8);
  }
}

function parseWebpInfo(buf: Buffer, out: ImageTechnicalMetadata): void {
  if (buf.length < 30) return;
  if (
    buf.subarray(0, 4).toString('latin1') !== 'RIFF' ||
    buf.subarray(8, 12).toString('latin1') !== 'WEBP'
  ) {
    return;
  }
  const chunk = buf.subarray(12, 16).toString('latin1');
  if (chunk === 'VP8X' && buf.length >= 30) {
    const w = 1 + buf[24] + (buf[25] << 8) + (buf[26] << 16);
    const h = 1 + buf[27] + (buf[28] << 8) + (buf[29] << 16);
    out.width = w;
    out.height = h;
    const flags = buf[20];
    if ((flags & 0x08) !== 0) out.exifPresent = true;
    if ((flags & 0x04) !== 0) out.hasXmpOrC2paHint = true;
  } else if (chunk === 'VP8 ' && buf.length >= 30) {
    out.width = buf.readUInt16LE(26) & 0x3fff;
    out.height = buf.readUInt16LE(28) & 0x3fff;
  } else if (chunk === 'VP8L' && buf.length >= 25) {
    const b0 = buf[21];
    const b1 = buf[22];
    const b2 = buf[23];
    const b3 = buf[24];
    out.width = 1 + (((b1 & 0x3f) << 8) | b0);
    out.height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
  }
}

export function extractImageTechnicalMetadata(
  buf: Buffer,
  mimeType: string
): ImageTechnicalMetadata {
  const normalizedMime = mimeType.toLowerCase();
  const format = normalizedMime.startsWith('image/')
    ? normalizedMime.slice(6).toUpperCase()
    : 'IMAGE';

  const out: ImageTechnicalMetadata = {
    format,
    mimeType: normalizedMime,
    byteSize: buf.length,
    sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    exifPresent: false,
    hasGpsData: false,
    hasXmpOrC2paHint: false,
    pngTextHints: [],
  };

  try {
    if (normalizedMime === 'image/jpeg' || normalizedMime === 'image/jpg') {
      parseJpegInfo(buf, out);
    } else if (normalizedMime === 'image/png') {
      parsePngInfo(buf, out);
    } else if (normalizedMime === 'image/gif') {
      parseGifInfo(buf, out);
    } else if (normalizedMime === 'image/webp') {
      parseWebpInfo(buf, out);
    }
  } catch {
    // Keep safe partial metadata on malformed images
  }

  out.aspectRatio = formatAspectRatio(out.width, out.height);
  return out;
}

export function formatImageMetadataForPrompt(meta: ImageTechnicalMetadata): string {
  const kb = (meta.byteSize / 1024).toFixed(1);
  const lines = [
    `MÉTADONNÉES TECHNIQUES RÉELLES DE L'IMAGE (extraction locale non biométrique) :`,
    `- Format : ${meta.format} (${meta.mimeType}), taille : ${kb} Ko (${meta.byteSize} octets)`,
    meta.width && meta.height
      ? `- Dimensions : ${meta.width} × ${meta.height} px${meta.aspectRatio ? ` (ratio ${meta.aspectRatio})` : ''}`
      : `- Dimensions : non déterminées`,
    `- Empreinte SHA-256 : ${meta.sha256}`,
    `- Bloc EXIF présent : ${meta.exifPresent ? 'oui' : 'non (souvent retiré par les réseaux sociaux, messageries ou exports)'}`,
  ];

  if (meta.cameraMake || meta.cameraModel) {
    lines.push(`- Appareil déclaré (EXIF) : ${[meta.cameraMake, meta.cameraModel].filter(Boolean).join(' ')}`);
  }
  if (meta.software) {
    lines.push(`- Logiciel déclaré : ${meta.software}`);
  }
  if (meta.dateTimeOriginal) {
    lines.push(`- Date de prise déclarée (EXIF) : ${meta.dateTimeOriginal}`);
  }
  if (meta.dateTimeModified) {
    lines.push(`- Date de modification déclarée (EXIF) : ${meta.dateTimeModified}`);
  }
  if (typeof meta.orientation === 'number') {
    lines.push(`- Orientation EXIF : ${meta.orientation}`);
  }
  lines.push(`- Données GPS intégrées détectées : ${meta.hasGpsData ? 'oui (coordonnées exactes non exposées par confidentialité)' : 'non'}`);
  lines.push(`- Marqueurs XMP / C2PA détectés : ${meta.hasXmpOrC2paHint ? 'oui (vérifiable avec un lecteur Content Credentials / C2PA)' : 'non'}`);
  if (meta.pngTextHints.length > 0) {
    lines.push(`- Champs texte PNG détectés : ${meta.pngTextHints.join(' | ')}`);
  }

  return lines.join('\n');
}
