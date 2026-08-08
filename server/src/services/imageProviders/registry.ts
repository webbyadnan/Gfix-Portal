import type { ImageProvider } from './types';
import { cloudflareProvider } from './cloudflare';

/** All registered image providers. Add new providers here. */
const providers: ImageProvider[] = [
  cloudflareProvider,
];

/**
 * Returns the list of all known providers, with a `configured` flag
 * indicating whether the required env vars are present.
 */
export function listProviders(): Array<ImageProvider & { configured: boolean }> {
  return providers.map((p) => ({
    ...p,
    configured: p.isConfigured(),
  }));
}

/**
 * Finds a provider by its id. Returns null if not found.
 */
export function getProvider(id: string): ImageProvider | null {
  return providers.find((p) => p.id === id) ?? null;
}

/**
 * Returns the first provider that is fully configured, or null if none are.
 */
export function getDefaultProvider(): ImageProvider | null {
  return providers.find((p) => p.isConfigured()) ?? null;
}