import { Router } from 'express';
import { login, acceptInvite, forgotPassword, resetPassword, verifyResetToken } from '../controllers/auth.controller';
import { loginLimiter, inviteAcceptLimiter } from '../middleware/rateLimit';

const router = Router();

// Rate-limited to slow credential-stuffing and mass invite-acceptance attempts.
router.post('/login', loginLimiter, login);
router.post('/accept-invite', inviteAcceptLimiter, acceptInvite);
router.post('/forgot-password', loginLimiter, forgotPassword);
router.post('/verify-reset-token', loginLimiter, verifyResetToken);
router.post('/reset-password', loginLimiter, resetPassword);

export default router;
