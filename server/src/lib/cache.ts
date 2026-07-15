// Tiny in-memory cache for hot, rarely-changing read endpoints.
//
// Scope: per-process only. On a single Railway container this is fine — a
// short TTL guarantees writes are visible within one interval. If you ever
// scale to multiple instances, swap this for Redis; the public API can stay
// the same.

type Entry<T> = { value: T; expiresAt: number };
const store = new Map<string, Entry<unknown>>();

// Occasionally sweep expired entries so the map doesn't grow without bound.
setInterval(() => {
  const now = Date.now();
  for (const [k, e] of store) if (e.expiresAt <= now) store.delete(k);
}, 60_000).unref();

export function getCached<T>(key: string): T | null {
  const e = store.get(key);
  if (!e) return null;
  if (e.expiresAt <= Date.now()) {
    store.delete(key);
    return null;
  }
  return e.value as T;
}

export function setCached<T>(key: string, value: T, ttlMs: number): T {
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
  return value;
}

// Convenience wrapper: return the cached value or compute+store it.
export async function cached<T>(key: string, ttlMs: number, compute: () => Promise<T>): Promise<T> {
  const hit = getCached<T>(key);
  if (hit !== null) return hit;
  const value = await compute();
  return setCached(key, value, ttlMs);
}

// Invalidate a specific key or an entire prefix. Call this from write paths
// that mutate the underlying data (e.g. after inviting a user, drop the
// users-list cache).
export function invalidate(keyOrPrefix: string, isPrefix = false): void {
  if (!isPrefix) {
    store.delete(keyOrPrefix);
    return;
  }
  for (const k of store.keys()) if (k.startsWith(keyOrPrefix)) store.delete(k);
}
