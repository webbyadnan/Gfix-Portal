// Helpers for HTTP-level caching on authed JSON endpoints.
//
// Together with Express's built-in ETag (weak, hash-based) and the browser's
// conditional-request handling, these headers let the browser SKIP network
// entirely for repeat calls within the max-age window, and return 304 (no
// body) if it needs to revalidate. For endpoints that also live in our
// in-memory cache (lib/cache.ts), align the max-age with the server-side TTL
// so the two layers don't disagree.
//
// Always mark responses `private` — they include user-scoped data, so no
// shared CDN or intermediary proxy should cache them.

import type { Response } from 'express';

export function setPrivateCache(res: Response, seconds: number): void {
  // must-revalidate lets the browser reuse the response for `seconds` but
  // makes it check with a conditional request after that instead of silently
  // stale-serving forever.
  res.setHeader('Cache-Control', `private, max-age=${seconds}, must-revalidate`);
  res.setHeader('Vary', 'Authorization');
}
