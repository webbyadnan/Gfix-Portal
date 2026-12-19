import express from 'express';
import cors from 'cors';
import compression from 'compression';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import dotenv from 'dotenv';

dotenv.config();

import { logger } from './lib/logger';

import authRoutes        from './routes/auth.routes';
import tasksRoutes       from './routes/tasks.routes';
import pointsRoutes      from './routes/points.routes';

import leaderboardRoutes from './routes/leaderboard.routes';
import announcementsRoutes from './routes/announcements.routes';
import reviewsRoutes     from './routes/reviews.routes';
import chatRoutes        from './routes/chat.routes';
import leaderRoutes      from './routes/leader.routes';
import ceoRoutes         from './routes/ceo.routes';
import notificationsRoutes from './routes/notification.routes';
import uploadRoutes        from './routes/upload.routes';
import profileRoutes       from './routes/profile.routes';
import commentsRoutes      from './routes/comments.routes';
import attachmentsRoutes   from './routes/attachments.routes';
import leaveRoutes         from './routes/leave';
import { aiRoutes }          from './routes/ai';
import teamProjectsRoutes    from './routes/teamProjects.routes';
import omRoutes              from './routes/om.routes';
import meetingsRoutes        from './routes/meetings.routes';
import projectTasksRoutes    from './routes/projectTasks.routes';
import conversationRoutes    from './routes/conversations.routes';
import activityRoutes        from './routes/activity.routes';
import searchRoutes          from './routes/search.routes';
import flagsRoutes           from './routes/featureFlags.routes';
import pushRoutes            from './routes/push.routes';
import presenceRoutes        from './routes/presence.routes';
import departmentsRoutes     from './routes/departments.routes';
import creativeRoutes        from './routes/creative.routes';
import { supportRoutes }     from './routes/support.routes';
import cronRoutes            from './routes/cron.routes';
import publicRoutes          from './routes/public.routes';
import adminRoutes           from './routes/admin.routes';
import portalRoutes          from './routes/portal.routes';
import wikiRoutes            from './routes/wiki.routes';
import taskDepsRoutes        from './routes/taskDependencies.routes';
import serviceRequestsRoutes from './routes/serviceRequests.routes';
import projectNotesRoutes     from './routes/projectNotes.routes';
import projectFilesRoutes     from './routes/projectFiles.routes';
import expoRoutes            from './routes/expo.routes';
import { maintenanceMiddleware } from './middleware/maintenance';
import { runInactivityCheck } from './jobs/inactivityCheck';
import { runSupportAutoClose } from './jobs/supportAutoClose';
import { cleanupDeletedMessagesAndSync } from './controllers/conversations.controller';
import { runExpoOverdueCheck } from './jobs/expoOverdue';
import { runExpoReminders } from './jobs/expoReminders';


const app = express();
const PORT = process.env.PORT || 4000;
const isProd = process.env.NODE_ENV === 'production';
// Set automatically by Vercel on every function invocation. Nothing else in
// this codebase sets it, so it's a reliable "are we running as a serverless
// function" check — see the .listen()/cron guards below.
const isServerless = !!process.env.VERCEL;

// Trust one hop of proxy (Railway / Render sit in front of the app). Required
// so rate-limit keys off the real client IP instead of the load balancer's.
if (isProd) app.set('trust proxy', 1);

// â”€â”€ Middleware â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const allowedOrigins = [
  process.env.CLIENT_URL || 'http://localhost:5173',
  'https://www.gfixdigital.com',
  'https://gfixdigital.com',
  'http://localhost:5173',
  ...(process.env.CORS_ORIGINS?.split(',').map(s => s.trim()) || []),
]
  .filter(Boolean)
  .map(url => url.replace(/\/$/, '')); // Strip trailing slashes

// Structured request logging â€” must be first so it captures the full
// request lifetime including everything below. Each request logs one line
// with method + url + status + response time; slow ones show up as warnings.
app.use(pinoHttp({
  logger,
  customLogLevel: (_req: any, res: any, err: any) => {
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    // Elevate slow requests (>1s) to warn so they're easy to spot in prod.
    const rt = Number(res.getHeader('x-response-time'));
    if (rt && rt > 1000) return 'warn';
    return 'info';
  },
  // Health checks would drown out real signal â€” drop them to trace.
  autoLogging: {
    ignore: (req: any) => req.url === '/health',
  },
  serializers: {
    req: (req: any) => ({ method: req.method, url: req.url }),
    res: (res: any) => ({ statusCode: res.statusCode }),
  },
}));

// Security headers. contentSecurityPolicy is off â€” CSP for the API would
// interfere with the browser client, and it's the client (Vercel) that should
// set CSP for the app shell anyway. HSTS + noSniff + frameguard are the wins.
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));

// gzip responses > 512B. Massive win on JSON API responses â€” the conversation
// list, task lists, and dashboards routinely compress 4-7x. Threshold left
// small because we know from the payload sizes that most responses are
// worth compressing.
app.use(compression({ threshold: 512 }));

app.use(cors({
  origin: (origin, cb) => {
    // allow requests with no origin (mobile apps, Postman, server-to-server)
    if (!origin) return cb(null, true);
    if (!isProd) return cb(null, true); // allow all in dev

    const normalizedOrigin = origin.replace(/\/$/, '');
    if (allowedOrigins.includes(normalizedOrigin)) {
      return cb(null, true);
    }

    logger.warn({ origin, allowedOrigins }, 'CORS request blocked');
    cb(null, false); // Block CORS without crashing the Express route
  },
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));

// Public routes — mounted BEFORE maintenance middleware so certificate
// verification stays available even during portal maintenance windows.
// The main website (gfixdigital.com) depends on this endpoint.
app.use('/api/public', publicRoutes);

app.use(maintenanceMiddleware);

// â”€â”€ Routes â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
app.use('/api/auth',        authRoutes);
app.use('/api/tasks',       tasksRoutes);
app.use('/api/points',      pointsRoutes);

app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api/announcements', announcementsRoutes);
app.use('/api/reviews',     reviewsRoutes);
app.use('/api/chat',        chatRoutes);
app.use('/api/leader',      leaderRoutes);
app.use('/api/ceo',         ceoRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/upload',       uploadRoutes);
app.use('/api/profile',      profileRoutes);
app.use('/api/tasks',        commentsRoutes);
app.use('/api/tasks',        attachmentsRoutes);
app.use('/api/leave',        leaveRoutes);
app.use('/api/ai',           aiRoutes);
app.use('/api/team/projects', teamProjectsRoutes);
app.use('/api/om',           omRoutes);
app.use('/api/meetings',     meetingsRoutes);
app.use('/api/project-tasks', projectTasksRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/activity',      activityRoutes);
app.use('/api/search',        searchRoutes);
app.use('/api/flags',         flagsRoutes);
app.use('/api/push',          pushRoutes);
app.use('/api/presence',          presenceRoutes);
app.use('/api/departments',      departmentsRoutes);
app.use('/api/creative',         creativeRoutes);
app.use('/api/support',          supportRoutes);
// Secret-protected job runners for the serverless deploy — see cron.routes.ts.
// Harmless to mount even on Render/Railway; nothing calls these there.
app.use('/api/cron',             cronRoutes);
app.use('/api/admin',            adminRoutes);
app.use('/api/portal',           portalRoutes);
app.use('/api/wiki',             wikiRoutes);
app.use('/api',                  taskDepsRoutes);
app.use('/api/service-requests', serviceRequestsRoutes);
app.use('/api/projects',         projectNotesRoutes);
app.use('/api/projects',         projectFilesRoutes);
app.use('/api/expo',             expoRoutes);

import http from 'http';
// import { initSocket } from './socket';

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ── Start / schedule ─────────────────────────────────────────
// Everything below assumes a persistent process — a bound port to listen on,
// and setInterval loops that live for the process's whole lifetime. Neither
// applies under Vercel: there is no port to bind (Vercel calls the exported
// app directly per-request) and no persistent process for setInterval to run
// in (each invocation starts and ends within one request). On Vercel, the two
// jobs below instead run via /api/cron/* on an external schedule — see
// VERCEL_DEPLOY.md.
if (!isServerless) {
  const server = http.createServer(app);
  // initSocket(server); // Disabled in favor of Supabase Realtime

  server.listen(PORT, () => {
    logger.info({ port: PORT, env: isProd ? 'production' : 'development' }, 'GFix Portal API started');
  });

  if (process.env.DISABLE_BACKGROUND_JOBS !== 'true') {

  // Inactivity sweep: runs once on boot, then every 24h. `.unref()` means a
  // single-job process can still exit cleanly during shutdown. Safe to run
  // from multiple instances — the job claims users with guarded UPDATEs.
  const INACTIVITY_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

  const scheduleInactivityCheck = (): void => {
    const run = () => {
      runInactivityCheck().catch((err) => logger.error({ err }, '[inactivity] daily check failed'));
    };
    run();
    setInterval(run, INACTIVITY_CHECK_INTERVAL_MS).unref();
  };

  scheduleInactivityCheck();

  // Support inactivity sweep. Runs every minute because the threshold is
  // five — a coarser tick would make "closed after 5 minutes" mean anything
  // up to double that. Each close is a guarded UPDATE, so overlapping
  // instances are safe.
  const SUPPORT_AUTO_CLOSE_INTERVAL_MS = 60 * 1000;

  const scheduleSupportAutoClose = (): void => {
    const run = () => {
      runSupportAutoClose().catch((err) => logger.error({ err }, '[support] auto-close sweep failed'));
    };
    run();
    setInterval(run, SUPPORT_AUTO_CLOSE_INTERVAL_MS).unref();
  };

  scheduleSupportAutoClose();
  // Self-healing cleanup for deleted messages and out-of-sync conversation previews.
  const CLEANUP_DELETED_INTERVAL_MS = 10 * 60 * 1000;
  const scheduleDeletedMessagesCleanup = (): void => {
    const run = () => {
      cleanupDeletedMessagesAndSync().catch((err) => logger.error({ err }, '[cleanup] deleted messages sweep failed'));
    };
    run();
    setInterval(run, CLEANUP_DELETED_INTERVAL_MS).unref();
  };

  scheduleDeletedMessagesCleanup();

  const runExpoCheck = () => runExpoOverdueCheck().catch(err => logger.error({ err }, '[expo] overdue sweep failed'));
  runExpoCheck();
  setInterval(runExpoCheck, 60 * 60 * 1000).unref();
  const runExpoAlerts = () => runExpoReminders().catch(err => logger.error({ err }, '[expo] reminder sweep failed'));
  runExpoAlerts();
  setInterval(runExpoAlerts, 60 * 60 * 1000).unref();
  }
}

export default app;


