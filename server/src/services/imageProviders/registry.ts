import type { ImageProvider } from './types';
import { cloudflareProvider } from './cloudflare';
import { logger } from '../../lib/logger';

const ALL_PROVIDERS: ImageProvider[] = [cloudflareProvider];

// Boot check — warn for any provider that lacks its required env vars
for (const p of ALL_PROVIDERS) {
  if (!p.isConfigured()) {
    logger.warn(`[imageProviders] ${p.displayName} (${p.id}) is missing config — marked disabled`);
  }
}

export function getProvider(id: string): ImageProvider | undefined {
  return ALL_PROVIDERS.find(p => p.id === id && p.isConfigured());
}

export function getDefaultProvider(): ImageProvider | undefined {
  return ALL_PROVIDERS.find(p => p.isConfigured());
}

export function listProviders() {
  return ALL_PROVIDERS.map(p => ({
    id:           p.id,
    displayName:  p.displayName,
    capabilities: p.capabilities,
    quota:        p.quota,
    configured:   p.isConfigured(),
  }));
}
