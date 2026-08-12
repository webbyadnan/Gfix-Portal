// Vercel serverless entrypoint. Vercel's Node builder treats any exported
// (req, res) handler in api/ as a function — an Express app already fits that
// shape, so re-exporting it here is enough; no serverless-http wrapper
// needed. All the real setup (middleware, routes, cron routes) lives in
// src/index.ts. That module guards its `server.listen()` and setInterval
// scheduling behind `!process.env.VERCEL` (set automatically by Vercel), so
// importing it here for its side effects is safe — it registers routes and
// stops, it doesn't try to bind a port.
import app from '../src/index';

export default app;
