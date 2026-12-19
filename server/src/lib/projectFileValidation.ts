import path from 'path';
import { BLOCKED_EXTENSIONS } from './upload';

export const DEFAULT_PROJECT_FILE_MAX_MB = 25;
export const MAX_PROJECT_FILE_NAME_LENGTH = 200;
export const MAX_PROJECT_FILES_PER_UPLOAD = 20;
export const MAX_PROJECT_LINK_TITLE_LENGTH = 150;
export const MAX_PROJECT_LINK_URL_LENGTH = 2048;

/** Extensions that are always treated as video, regardless of MIME type. */
export const VIDEO_EXTENSIONS = new Set([
  '.mp4', '.mov', '.avi', '.mkv', '.wmv', '.flv', '.webm', '.m4v',
  '.mpeg', '.mpg', '.3gp', '.ogv', '.ts', '.mts', '.m2ts',
]);

export function getProjectFileMaxMb(): number {
  const raw = process.env.PROJECT_FILE_MAX_MB;
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_PROJECT_FILE_MAX_MB;
}

export function getProjectFileMaxBytes(): number {
  return Math.floor(getProjectFileMaxMb() * 1024 * 1024);
}

export function formatProjectFileMaxSize(): string {
  const mb = getProjectFileMaxMb();
  return Number.isInteger(mb) ? `${mb} MB` : `${mb.toFixed(1)} MB`;
}

export function isVideoMime(mime: string | null | undefined): boolean {
  return typeof mime === 'string' && mime.trim().toLowerCase().startsWith('video/');
}

export function hasVideoExtension(name: string): boolean {
  const ext = path.extname(name || '').toLowerCase();
  return VIDEO_EXTENSIONS.has(ext);
}

function matchesAscii(buffer: Uint8Array, offset: number, text: string): boolean {
  if (offset + text.length > buffer.length) return false;
  for (let i = 0; i < text.length; i += 1) {
    if (buffer[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

function matchesBytes(buffer: Uint8Array, offset: number, signature: number[]): boolean {
  if (offset + signature.length > buffer.length) return false;
  for (let i = 0; i < signature.length; i += 1) {
    if (buffer[offset + i] !== signature[i]) return false;
  }
  return true;
}

/**
 * Content-based video sniffing for renamed files. Checks the common container
 * signatures without trusting the client-supplied extension or MIME type.
 */
export function hasVideoMagicBytes(buffer: Uint8Array): boolean {
  if (!buffer || buffer.length < 4) return false;

  // MP4 / MOV / M4V / 3GP — ISO Base Media File Format boxes.
  if (matchesAscii(buffer, 4, 'ftyp')) return true;
  if (
    matchesAscii(buffer, 4, 'moov') ||
    matchesAscii(buffer, 4, 'mdat') ||
    matchesAscii(buffer, 4, 'wide')
  ) {
    return true;
  }

  // AVI — RIFF container with an AVI form type.
  if (matchesAscii(buffer, 0, 'RIFF') && matchesAscii(buffer, 8, 'AVI')) return true;

  // Matroska (MKV) / WebM — EBML header.
  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return true;
  }

  // FLV.
  if (matchesAscii(buffer, 0, 'FLV')) return true;

  // ASF / WMV GUID.
  if (
    matchesBytes(buffer, 0, [
      0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11,
      0xa6, 0xd9, 0x00, 0xaa, 0x00, 0x62, 0xce, 0x6c,
    ])
  ) {
    return true;
  }

  // MPEG program stream / elementary video start codes.
  if (
    buffer[0] === 0x00 &&
    buffer[1] === 0x00 &&
    buffer[2] === 0x01 &&
    (buffer[3] === 0xba || buffer[3] === 0xb3)
  ) {
    return true;
  }

  // Ogg container (OGV).
  if (matchesAscii(buffer, 0, 'OggS')) return true;

  // MPEG transport streams: 188-byte TS packets or 192-byte M2TS packets.
  if (buffer.length >= 189 && buffer[0] === 0x47 && buffer[188] === 0x47) return true;
  if (buffer.length >= 197 && buffer[4] === 0x47 && buffer[196] === 0x47) return true;

  return false;
}

/** Rejects renamed Windows PE, Linux ELF and macOS Mach-O executables. */
export function hasExecutableMagicBytes(buffer: Uint8Array): boolean {
  if (!buffer || buffer.length < 2) return false;

  // PE/COFF (Windows .exe/.dll): MZ header plus a PE signature at e_lfanew.
  if (buffer[0] === 0x4d && buffer[1] === 0x5a) {
    if (buffer.length >= 0x40) {
      const peOffset =
        buffer[0x3c] |
        (buffer[0x3d] << 8) |
        (buffer[0x3e] << 16) |
        (buffer[0x3f] << 24);
      if (peOffset >= 0 && peOffset + 4 <= buffer.length && matchesAscii(buffer, peOffset, 'PE\0\0')) {
        return true;
      }
    }
  }

  // ELF.
  if (buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46) {
    return true;
  }

  // Mach-O (32/64-bit, both endiannesses) and universal/fat binaries.
  if (
    matchesBytes(buffer, 0, [0xfe, 0xed, 0xfa, 0xce]) ||
    matchesBytes(buffer, 0, [0xfe, 0xed, 0xfa, 0xcf]) ||
    matchesBytes(buffer, 0, [0xce, 0xfa, 0xed, 0xfe]) ||
    matchesBytes(buffer, 0, [0xcf, 0xfa, 0xed, 0xfe]) ||
    matchesBytes(buffer, 0, [0xca, 0xfe, 0xba, 0xbe])
  ) {
    return true;
  }

  return false;
}

export function sanitizeOriginalFileName(raw: string): { name: string } | { error: string } {
  if (typeof raw !== 'string') return { error: 'File name is required.' };
  if (raw.includes('\0')) return { error: 'File name contains invalid characters.' };

  // Never trust path segments supplied by the client (both slash styles).
  const base = raw.replace(/\\/g, '/').split('/').pop() ?? '';
  const cleaned = base.replace(/[\x00-\x1f\x7f]/g, '').trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return { error: 'File name is required.' };
  }
  if (cleaned.length > MAX_PROJECT_FILE_NAME_LENGTH) {
    return { error: `File name is too long. Maximum ${MAX_PROJECT_FILE_NAME_LENGTH} characters.` };
  }

  // Strip trailing dots/spaces that Windows treats specially.
  const safe = cleaned.replace(/[.\s]+$/g, '');
  if (!safe || safe === '.' || safe === '..') {
    return { error: 'File name is required.' };
  }
  return { name: safe };
}

export function sanitizeMimeType(raw: string | null | undefined): string {
  const mime = (raw || '').split(';')[0].trim().toLowerCase();
  const token = '[a-z0-9][a-z0-9!#$&^_.+-]{0,63}';
  return new RegExp(`^${token}/${token}$`).test(mime) ? mime : 'application/octet-stream';
}

/** Accepts only absolute http/https links (e.g. Google Drive, Dropbox, websites). */
export function sanitizeProjectLinkUrl(raw: unknown): { url: string } | { error: string } {
  if (typeof raw !== 'string') return { error: 'URL is required.' };
  const trimmed = raw.trim();
  if (!trimmed) return { error: 'URL is required.' };
  if (trimmed.length > MAX_PROJECT_LINK_URL_LENGTH) {
    return {
      error: `URL is too long. Maximum ${MAX_PROJECT_LINK_URL_LENGTH} characters.`,
    };
  }
  if (/[\x00-\x1f\x7f]/.test(trimmed)) {
    return { error: 'URL contains invalid characters.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { error: 'Enter a valid URL beginning with http:// or https://.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { error: 'Only http:// and https:// links are allowed.' };
  }
  if (!parsed.hostname) {
    return { error: 'Enter a valid URL beginning with http:// or https://.' };
  }

  const normalized = parsed.toString();
  if (normalized.length > MAX_PROJECT_LINK_URL_LENGTH) {
    return {
      error: `URL is too long. Maximum ${MAX_PROJECT_LINK_URL_LENGTH} characters.`,
    };
  }
  return { url: normalized };
}

/** Optional link title; blank titles default to the destination hostname. */
export function sanitizeProjectLinkTitle(raw: unknown, url: string): { title: string } | { error: string } {
  let fallback = 'External link';
  try {
    const host = new URL(url).hostname.replace(/^www\./i, '');
    if (host) fallback = host;
  } catch {
    // `url` is validated before this helper is called; keep the generic fallback.
  }
  fallback = fallback.slice(0, MAX_PROJECT_LINK_TITLE_LENGTH);

  if (raw === undefined || raw === null || raw === '') return { title: fallback };
  if (typeof raw !== 'string') return { error: 'Title must be text.' };

  const cleaned = raw
    .replace(/[\x00-\x1f\x7f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return { title: fallback };
  if (cleaned.length > MAX_PROJECT_LINK_TITLE_LENGTH) {
    return {
      error: `Title is too long. Maximum ${MAX_PROJECT_LINK_TITLE_LENGTH} characters.`,
    };
  }
  return { title: cleaned };
}

export interface ProjectFileCandidate {
  originalname: string;
  mimetype?: string;
  buffer: Buffer;
  size: number;
}

export interface ValidatedProjectFile {
  originalName: string;
  mimeType: string;
  size: number;
  buffer: Buffer;
}

export type ProjectFileValidationResult =
  | { ok: true; file: ValidatedProjectFile }
  | { ok: false; error: string };

export function validateProjectFileCandidate(
  candidate: ProjectFileCandidate,
  maxBytes: number = getProjectFileMaxBytes(),
): ProjectFileValidationResult {
  const nameResult = sanitizeOriginalFileName(candidate.originalname || '');
  if ('error' in nameResult) return { ok: false, error: nameResult.error };

  const originalName = nameResult.name;
  const buffer = candidate.buffer;
  const sniff = buffer ? buffer.subarray(0, Math.min(buffer.length, 1024)) : new Uint8Array();

  if (
    isVideoMime(candidate.mimetype) ||
    hasVideoExtension(originalName) ||
    hasVideoMagicBytes(sniff)
  ) {
    return { ok: false, error: 'Video files are not allowed.' };
  }

  const ext = path.extname(originalName).toLowerCase();
  if (BLOCKED_EXTENSIONS.has(ext) || hasExecutableMagicBytes(sniff)) {
    return { ok: false, error: 'Executable and script files are not allowed.' };
  }

  if (!buffer || buffer.length === 0 || candidate.size === 0) {
    return { ok: false, error: 'Empty files are not allowed.' };
  }

  if (buffer.length > maxBytes || candidate.size > maxBytes) {
    return {
      ok: false,
      error: `File is too large. Maximum size is ${formatProjectFileMaxSize()}.`,
    };
  }

  return {
    ok: true,
    file: {
      originalName,
      mimeType: sanitizeMimeType(candidate.mimetype),
      size: buffer.length,
      buffer,
    },
  };
}
