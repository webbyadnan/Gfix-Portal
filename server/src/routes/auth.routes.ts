import { Router } from 'express';
import { login, acceptInvite } from '../controllers/auth.controller';
import { loginLimiter, inviteAcceptLimiter } from '../middleware/rateLimit';

const router = Router();

// Rate-limited to slow credential-stuffing and mass invite-acceptance attempts.
router.post('/login', loginLimiter, login);
router.post('/accept-invite', inviteAcceptLimiter, acceptInvite);

export default router;
