import rateLimit from 'express-rate-limit';

// Rate limiters keyed by IP. Different profiles for different attack surfaces.
// standardHeaders returns RateLimit-* headers so a well-behaved client can
// self-throttle instead of just failing.
//
// NOTE: this is in-memory per Node process. On a single Railway container
// that's the whole world, so it's fine. If we scale out horizontally, swap
// the store for Redis via rate-limit-redis — the same limits will apply.

const commonOptions = {
  standardHeaders: 'draft-8' as const,
  legacyHeaders: false,
  // Trust the proxy chain — Railway sets X-Forwarded-For. Enable in prod so
  // we rate-limit real client IPs, not the load balancer.
  // (Actual `trust proxy` is set at the app level in index.ts.)
};

// Login: sharpest attack surface (credential stuffing). Small window, tight cap.
export const loginLimiter = rateLimit({
  ...commonOptions,
  windowMs: 15 * 60 * 1000,       // 15 min rolling window
  limit: 20,                       // 20 attempts per IP per window
  message: { message: 'Too many login attempts. Please try again in a few minutes.' },
});

// Invite acceptance: less common but still worth a lid.
export const inviteAcceptLimiter = rateLimit({
  ...commonOptions,
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: { message: 'Too many invite acceptance attempts. Please try again shortly.' },
});

// Search: expensive DB endpoint. Fair-use cap so a runaway keystroke loop
// (or a scraper) can't hammer it.
export const searchLimiter = rateLimit({
  ...commonOptions,
  windowMs: 60 * 1000,             // per-minute
  limit: 90,                        // ~1.5/s sustained is plenty for real use
  message: { message: 'Search rate limit exceeded. Slow down.' },
});
