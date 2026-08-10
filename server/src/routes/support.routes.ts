import { Router, RequestHandler, Response, NextFunction } from 'express';
import { verifyToken, AuthRequest } from '../middleware/auth';
import { requireSupportAgent, requireSupportInsights } from '../middleware/requireOM';
import {
  askAi,
  createTicket,
  myTickets,
  activeTicket,
  getTicket,
  cancelTicket,
  getQueue,
  getQueueHistory,
  acceptTicket,
  sendMessage,
  closeTicket,
  releaseTicket,
  rateTicket,
  myAgentRatings,
  getAnalytics,
  getOnlineAgents,
  setPriority,
  addNote,
  markRead,
  reactToMessage,
  getCannedReplies,
} from '../controllers/support.controller';

const router = Router();

/**
 * Express 4 does not catch rejected promises from async handlers — an
 * unexpected throw would leave the request hanging until the client times out.
 * Every route below is wrapped so failures become a normal 500 instead.
 */
function wrap(handler: (req: AuthRequest, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next: NextFunction) => {
    handler(req as AuthRequest, res).catch((err) => {
      console.error(`[support] ${req.method} ${req.originalUrl} failed:`, err);
      if (!res.headersSent) res.status(500).json({ message: 'Something went wrong.' });
      else next(err);
    });
  };
}

// The widget ships to every role, so only a valid session is required here.
router.use(verifyToken);

// ── AI assistant ────────────────────────────────────────────
router.post('/ai/ask', wrap(askAi));

// Wording templates, not data — safe for any signed-in user to read.
router.get('/canned-replies', wrap(getCannedReplies));

// ── User side ───────────────────────────────────────────────
// Every role: the ticket form needs it to say whether anyone is around.
router.get('/agents/online', wrap(getOnlineAgents));

router.post('/tickets', wrap(createTicket));
// Static segments before '/tickets/:id' — otherwise "mine" and "active" would
// be captured as an id.
router.get('/tickets/mine', wrap(myTickets));
router.get('/tickets/active', wrap(activeTicket));
router.get('/tickets/:id', wrap(getTicket));
router.post('/tickets/:id/cancel', wrap(cancelTicket));

// ── Shared by both sides (the controller checks owner vs assigned agent) ──
router.post('/tickets/:id/messages', wrap(sendMessage));
router.post('/tickets/:id/close', wrap(closeTicket));
router.post('/tickets/:id/read', wrap(markRead));
router.post('/messages/:id/react', wrap(reactToMessage));

// ── Rating: owner only, enforced in the controller ──────────
router.post('/tickets/:id/rating', wrap(rateTicket));

// ── Support staff: OM, Sub-OM, or a CEO-appointed Support Agent ──
// Deliberately NOT requireOperations. A Support Agent works the queue and has
// no access to the Operations section.
router.get('/queue', requireSupportAgent, wrap(getQueue));
router.get('/queue/history', requireSupportAgent, wrap(getQueueHistory));
router.post('/tickets/:id/accept', requireSupportAgent, wrap(acceptTicket));
// Notes are ops-only at the route, and live in a table that is not published
// to realtime, so there is no path by which a user receives one.
router.post('/tickets/:id/notes', requireSupportAgent, wrap(addNote));
// Any ops user can retriage, not only the assignee: a ticket sitting unclaimed
// at the wrong urgency is exactly the case that needs fixing.
router.patch('/tickets/:id/priority', requireSupportAgent, wrap(setPriority));
// Release is ops-only and additionally scoped to the assignee in the controller.
router.post('/tickets/:id/release', requireSupportAgent, wrap(releaseTicket));
router.get('/agents/me/ratings', requireSupportAgent, wrap(myAgentRatings));

// Aggregate reporting only, which is why executives can reach it. Nothing here
// exposes a ticket, a transcript, or who said what.
router.get('/analytics', requireSupportInsights, wrap(getAnalytics));

export { router as supportRoutes };
