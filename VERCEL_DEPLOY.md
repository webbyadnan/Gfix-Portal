# Deploying to Vercel

This repo is two separate npm projects (`client/`, `server/`), not a
workspace monorepo, so it deploys as **two separate Vercel projects** from
the same GitHub repo — one per "Root Directory". Same pattern Vercel uses for
any monorepo with multiple apps.

Chat, notifications, and the support ticket system already run on Supabase
Realtime (see `server/scripts/enable_realtime.ts`), not Socket.IO — nothing
to change there. Socket.IO code in `server/src/socket.ts` /
`server/src/lib/presence.ts` is already disabled/dead in production and can
stay that way.

## 1. Backend project (`server/`)

The Expo tables are already applied to the connected Supabase database. For a
new database, apply the targeted SQL files in order (`expo-only.sql`,
`expo-task-review.sql`, then `expo-task-events.sql`) before deploying the API.
The build command compiles TypeScript and does not change the database schema.

1. In Vercel: **Add New → Project**, import this GitHub repo.
2. **Root Directory**: `server`
3. Framework preset: **Other** (it's an Express app under `api/`, not a
   framework Vercel auto-detects).
4. Build & install commands: leave default (`npm install`, which runs the
   existing `postinstall: prisma generate` script — this is what picks up the
   `binaryTargets` change in `schema.prisma` so the correct Prisma engine
   ships for Vercel's Linux runtime).
5. **Environment Variables** — add everything from `server/.env.example`
   (`DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, `CLIENT_URL`, `CORS_ORIGINS`,
   `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `IMAGEKIT_PRIVATE_KEY`,
   `NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY`, `NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT`,
   `GROQ_API_KEY`, and the Creative Studio image-gen vars), **plus one new
   one**:
   - `CRON_SECRET` — generate a long random string yourself (e.g.
     `openssl rand -hex 32`). This protects `/api/cron/*` from being called by
     anyone but your scheduler.

   > ⚠️ The `GROQ_API_KEY` value currently committed in `server/.env.example`
   > looks like a real key, not a placeholder. Rotate it (generate a new one,
   > revoke the old) before or right after this migration, and set the new
   > value here — don't reuse a key that's sat in git history.

6. Deploy. You'll get a URL like `https://gfix-portal-api.vercel.app`.
7. Sanity check: `curl https://gfix-portal-api.vercel.app/health` should
   return `{"status":"ok",...}`.

## 2. Frontend project (`client/`)

1. **Add New → Project** again, same repo.
2. **Root Directory**: `client`
3. Framework preset: **Vite** (auto-detected). `client/vercel.json` already
   has the SPA rewrite rule needed for client-side routing.
4. **Environment Variables**:
   - `VITE_API_URL` = the backend URL from step 1 (e.g.
     `https://gfix-portal-api.vercel.app`).
5. Deploy. You'll get your production client URL.

## 3. Close the loop: point the backend's CORS at the frontend

Back in the **backend** project's env vars, set `CLIENT_URL` (and/or
`CORS_ORIGINS`, comma-separated if you need more than one origin) to the
frontend URL from step 2, then redeploy the backend so it takes effect.
Without this, the browser will get CORS errors calling the API.

## 4. Set up the external cron (free, replaces `setInterval`)

The backend no longer self-schedules background jobs when running on Vercel
— there's no persistent process for `setInterval` to live in. Instead, two
routes exist for an external scheduler to call:

- `POST /api/cron/inactivity-check` — call **once a day**
- `POST /api/cron/support-auto-close` — call **every 1 minute**
- `POST /api/cron/expo-overdue` — call **every hour** to record missed Malakand Expo deadlines and remove members after their third missed task.
- `POST /api/cron/expo-reminders` — call **every hour** for 48-hour assignee reminders and 24-hour assignee/leadership alerts.

Both require the header `Authorization: Bearer <CRON_SECRET>` (the same
value you set in step 1.5).

Using [cron-job.org](https://cron-job.org) (free):
1. Create an account, add a new cron job.
2. URL: `https://gfix-portal-api.vercel.app/api/cron/support-auto-close`,
   schedule: every 1 minute, method: POST.
3. Under "Advanced" → add a custom header:
   `Authorization: Bearer <your CRON_SECRET>`.
4. Repeat for `/api/cron/inactivity-check` on a daily schedule.

(A GitHub Actions workflow with a `schedule:` cron trigger calling these same
URLs with `curl` works equally well if you'd rather keep it in-repo — ask if
you want that written out instead.)

## 5. Known tradeoffs of this setup

- **Rate limiting** (`server/src/middleware/rateLimit.ts`) and the small
  in-memory read cache (`server/src/lib/cache.ts`) are per-process today. On
  Vercel, each function instance has its own copy, so login/invite/search
  rate limits become looser (each concurrent instance gets its own counter)
  and the cache mostly stops helping (cold functions have nothing cached).
  Neither breaks anything — they just do less than they did on a single
  always-on Render/Railway process. If you want them fully correct again
  later, that's a swap to a shared store (Upstash Redis has a free tier that
  works well with Vercel) — not needed to ship this migration.
- Vercel Hobby functions have a default execution timeout; `vercel.json` sets
  `maxDuration: 30` for the API function. If any route (e.g. AI/image
  generation in `server/src/routes/ai.ts` or `creative.routes.ts`) regularly
  needs longer, that number — and possibly the Vercel plan — needs raising.
