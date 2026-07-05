import { Router } from 'express';
import { login, acceptInvite } from '../controllers/auth.controller';

const router = Router();

router.post('/login', login);
router.post('/accept-invite', acceptInvite);

export default router;
