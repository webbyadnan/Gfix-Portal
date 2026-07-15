import express from 'express';
import cors from 'cors';
import compression from 'compression';
import helmet from 'helmet';
import dotenv from 'dotenv';

dotenv.config();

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
import { maintenanceMiddleware } from './middleware/maintenance';


const app = express();
const PORT = process.env.PORT || 4000;
const isProd = process.env.NODE_ENV === 'production';

// ── Middleware ──────────────────────────────────────────────
const allowedOrigins = [
  process.env.CLIENT_URL || 'http://localhost:5173',
  ...(process.env.CORS_ORIGINS?.split(',').map(s => s.trim()) || []),
]
  .filter(Boolean)
  .map(url => url.replace(/\/$/, '')); // Strip trailing slashes

// Security headers. contentSecurityPolicy is off — CSP for the API would
// interfere with the browser client, and it's the client (Vercel) that should
// set CSP for the app shell anyway. HSTS + noSniff + frameguard are the wins.
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
}));

// gzip responses > 512B. Massive win on JSON API responses — the conversation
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

    console.warn(`[CORS] Request from origin ${origin} was blocked. Allowed origins:`, allowedOrigins);
    cb(null, false); // Block CORS without crashing the Express route
  },
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(maintenanceMiddleware);

// ── Routes ──────────────────────────────────────────────────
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

import http from 'http';
// import { initSocket } from './socket';

const server = http.createServer(app);
// initSocket(server); // Disabled in favor of Supabase Realtime

// ── Health check (after socket init so it's registered) ────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ── Start ───────────────────────────────────────────────────
server.listen(PORT, () => {
  console.log(`GFix Portal API running on port ${PORT} [${isProd ? 'production' : 'development'}]`);
});

export default app;
