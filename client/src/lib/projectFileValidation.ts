export const DEFAULT_PROJECT_FILE_MAX_MB = 25;
export const MAX_PROJECT_FILE_NAME_LENGTH = 200;
export const MAX_PROJECT_FILES_PER_UPLOAD = 20;
export const MAX_PROJECT_LINK_TITLE_LENGTH = 150;
export const MAX_PROJECT_LINK_URL_LENGTH = 2048;

export const VIDEO_EXTENSIONS = new Set([
  '.mp4', '.mov', '.avi', '.mkv', '.wmv', '.flv', '.webm', '.m4v',
  '.mpeg', '.mpg', '.3gp', '.ogv', '.ts', '.mts', '.m2ts',
]);

export const BLOCKED_EXECUTABLE_EXTENSIONS = new Set([
  '.exe', '.msi', '.msix', '.appx', '.com', '.scr', '.cpl', '.dll', '.sys', '.drv',
  '.bat', '.cmd', '.ps1', '.psm1', '.vbs', '.vbe', '.js', '.jse', '.wsf', '.wsh',
  '.hta', '.sh', '.bash', '.zsh', '.py', '.pl', '.rb', '.php',
  '.app', '.dmg', '.pkg', '.deb', '.rpm', '.run', '.bin', '.command',
  '.docm', '.xlsm', '.pptm', '.dotm', '.xlam', '.jar', '.reg', '.lnk', '.scf',
]);

export function getProjectFileMaxMb(): number {
  const raw = import.meta.env.VITE_PROJECT_FILE_MAX_MB as string | undefined;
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

function fileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx > -1 ? name.slice(idx).toLowerCase() : '';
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

/** Mirrors the server-side container sniffing for renamed video files. */
export function hasVideoMagicBytes(buffer: Uint8Array): boolean {
  if (!buffer || buffer.length < 4) return false;

  if (matchesAscii(buffer, 4, 'ftyp')) return true;
  if (
    matchesAscii(buffer, 4, 'moov') ||
    matchesAscii(buffer, 4, 'mdat') ||
    matchesAscii(buffer, 4, 'wide')
  ) {
    return true;
  }

  if (matchesAscii(buffer, 0, 'RIFF') && matchesAscii(buffer, 8, 'AVI')) return true;

  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return true;
  }

  if (matchesAscii(buffer, 0, 'FLV')) return true;

  if (
    matchesBytes(buffer, 0, [
      0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11,
      0xa6, 0xd9, 0x00, 0xaa, 0x00, 0x62, 0xce, 0x6c,
    ])
  ) {
    return true;
  }

  if (
    buffer[0] === 0x00 &&
    buffer[1] === 0x00 &&
    buffer[2] === 0x01 &&
    (buffer[3] === 0xba || buffer[3] === 0xb3)
  ) {
    return true;
  }

  if (matchesAscii(buffer, 0, 'OggS')) return true;

  if (buffer.length >= 189 && buffer[0] === 0x47 && buffer[188] === 0x47) return true;
  if (buffer.length >= 197 && buffer[4] === 0x47 && buffer[196] === 0x47) return true;

  return false;
}

export function hasExecutableMagicBytes(buffer: Uint8Array): boolean {
  if (!buffer || buffer.length < 2) return false;

  if (buffer[0] === 0x4d && buffer[1] === 0x5a && buffer.length >= 0x40) {
    const peOffset =
      buffer[0x3c] |
      (buffer[0x3d] << 8) |
      (buffer[0x3e] << 16) |
      (buffer[0x3f] << 24);
    if (peOffset >= 0 && peOffset + 4 <= buffer.length && matchesAscii(buffer, peOffset, 'PE\0\0')) {
      return true;
    }
  }

  if (buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46) {
    return true;
  }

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

export interface ClientLinkValidationResult {
  ok: boolean;
  url?: string;
  title?: string;
  error?: string;
}

/** Mirrors server validation for external links added to the FILES tab. */
export function validateProjectLinkInput(
  rawUrl: string,
  rawTitle: string,
): ClientLinkValidationResult {
  const trimmedUrl = (rawUrl || '').trim();
  if (!trimmedUrl) return { ok: false, error: 'URL is required.' };
  if (trimmedUrl.length > MAX_PROJECT_LINK_URL_LENGTH) {
    return {
      ok: false,
      error: `URL is too long. Maximum ${MAX_PROJECT_LINK_URL_LENGTH} characters.`,
    };
  }
  if (/[\x00-\x1f\x7f]/.test(trimmedUrl)) {
    return { ok: false, error: 'URL contains invalid characters.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmedUrl);
  } catch {
    return { ok: false, error: 'Enter a valid URL beginning with http:// or https://.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// links are allowed.' };
  }
  if (!parsed.hostname) {
    return { ok: false, error: 'Enter a valid URL beginning with http:// or https://.' };
  }

  const normalizedUrl = parsed.toString();
  if (normalizedUrl.length > MAX_PROJECT_LINK_URL_LENGTH) {
    return {
      ok: false,
      error: `URL is too long. Maximum ${MAX_PROJECT_LINK_URL_LENGTH} characters.`,
    };
  }

  const cleanedTitle = (rawTitle || '')
    .replace(/[\x00-\x1f\x7f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleanedTitle.length > MAX_PROJECT_LINK_TITLE_LENGTH) {
    return {
      ok: false,
      error: `Title is too long. Maximum ${MAX_PROJECT_LINK_TITLE_LENGTH} characters.`,
    };
  }

  return {
    ok: true,
    url: normalizedUrl,
    title: cleanedTitle || undefined,
  };
}

export interface ClientFileValidationResult {
  ok: boolean;
  error?: string;
}

export async function validateProjectFileForUpload(
  file: File,
  maxBytes: number = getProjectFileMaxBytes(),
): Promise<ClientFileValidationResult> {
  const name = (file.name || '').trim();
  if (!name) return { ok: false, error: 'File name is required.' };
  if (name.length > MAX_PROJECT_FILE_NAME_LENGTH) {
    return {
      ok: false,
      error: `File name is too long. Maximum ${MAX_PROJECT_FILE_NAME_LENGTH} characters.`,
    };
  }

  const ext = fileExtension(name);
  if ((file.type || '').toLowerCase().startsWith('video/') || VIDEO_EXTENSIONS.has(ext)) {
    return { ok: false, error: 'Video files are not allowed.' };
  }
  if (BLOCKED_EXECUTABLE_EXTENSIONS.has(ext)) {
    return { ok: false, error: 'Executable and script files are not allowed.' };
  }
  if (file.size === 0) {
    return { ok: false, error: 'Empty files are not allowed.' };
  }
  if (file.size > maxBytes) {
    return {
      ok: false,
      error: `File is too large. Maximum size is ${formatProjectFileMaxSize()}.`,
    };
  }

  try {
    const sniff = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
    if (hasVideoMagicBytes(sniff)) {
      return { ok: false, error: 'Video files are not allowed.' };
    }
    if (hasExecutableMagicBytes(sniff)) {
      return { ok: false, error: 'Executable and script files are not allowed.' };
    }
  } catch {
    // If the browser cannot read the slice, the server still performs the check.
  }

  return { ok: true };
}
