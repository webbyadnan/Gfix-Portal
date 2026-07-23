import { Router } from 'express';
import { login, acceptInvite, forgotPassword, resetPassword } from '../controllers/auth.controller';
import { loginLimiter, inviteAcceptLimiter } from '../middleware/rateLimit';

const router = Router();

// Rate-limited to slow credential-stuffing and mass invite-acceptance attempts.
router.post('/login', loginLimiter, login);
router.post('/accept-invite', inviteAcceptLimiter, acceptInvite);
router.post('/forgot-password', loginLimiter, forgotPassword);
router.post('/reset-password', loginLimiter, resetPassword);

export default router;
