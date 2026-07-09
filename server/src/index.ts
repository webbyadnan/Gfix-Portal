import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();

import authRoutes        from './routes/auth.routes';
import tasksRoutes       from './routes/tasks.routes';
import pointsRoutes      from './routes/points.routes';
import attendanceRoutes  from './routes/attendance.routes';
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

const app = express();
const PORT = process.env.PORT || 4000;

// ── Middleware ──────────────────────────────────────────────
const allowedOrigins = [
  process.env.CLIENT_URL || 'http://localhost:5173',
  ...(process.env.CORS_ORIGINS?.split(',').map(s => s.trim()) || []),
];
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    cb(null, true); // allow all in dev — disable in production
  },
}));
app.use(express.json());

// ── Health check ────────────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use((req, res, next) => {
  const originalSend = res.send;
  res.send = function (body) {
    if (res.statusCode === 401) {
      console.error('!!! GLOBAL 401 TRIGGERED !!!');
      console.error(`URL: ${req.method} ${req.originalUrl}`);
      console.error(`Response Body: ${body}`);
      console.error(`Stack trace:`, new Error().stack);
    }
    return originalSend.call(this, body);
  };
  next();
});

// ── Routes ──────────────────────────────────────────────────
app.use('/api/auth',        authRoutes);
app.use('/api/tasks',       tasksRoutes);
app.use('/api/points',      pointsRoutes);
app.use('/api/attendance',  attendanceRoutes);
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

import http from 'http';
import { initSocket } from './socket';

const server = http.createServer(app);
initSocket(server);

// ── Start ───────────────────────────────────────────────────
server.listen(PORT, () => {
  console.log(`GFix Portal API & Socket.io running on http://localhost:${PORT}`);
});

export default app;
