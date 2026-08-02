import { logger } from '../lib/logger';

// Generated images are shown once and never archived, so they are held in
// memory and handed to the client as a data URI instead of being uploaded to
// ImageKit. Nothing is persisted — a server restart simply drops them.

interface StoredImage {
  buffer:    Buffer;
  mimeType:  string;
  expiresAt: number;
}

// Long enough to survive a poll, a re-render and a download click; short
// enough that a busy day cannot grow the heap without bound.
const TTL_MS      = 15 * 60 * 1000;
const MAX_ENTRIES = 30;

const store = new Map<string, StoredImage>();

function evictExpired(now: number): void {
  for (const [jobId, image] of store) {
    if (image.expiresAt <= now) store.delete(jobId);
  }
}

export function putImage(jobId: string, buffer: Buffer, mimeType: string): void {
  const now = Date.now();
  evictExpired(now);

  // Map preserves insertion order, so the first key is the oldest entry.
  while (store.size >= MAX_ENTRIES) {
    const oldest = store.keys().next();
    if (oldest.done) break;
    store.delete(oldest.value);
  }

  store.set(jobId, { buffer, mimeType, expiresAt: now + TTL_MS });
  logger.info({ jobId, bytes: buffer.length, held: store.size }, '[imageStore] image held in memory');
}

/**
 * Returns the image as a data URI, or null once it has expired or been evicted.
 */
export function getImageDataUrl(jobId: string): string | null {
  const image = store.get(jobId);
  if (!image) return null;

  if (image.expiresAt <= Date.now()) {
    store.delete(jobId);
    return null;
  }

  return `data:${image.mimeType};base64,${image.buffer.toString('base64')}`;
}

export function dropImage(jobId: string): void {
  store.delete(jobId);
}
