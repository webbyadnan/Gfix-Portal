import { Router } from 'express';
import { inviteMember } from '../controllers/portal.controller';

const router = Router();

// Called by the main website (gfixdigital.com/admin/interns) when an intern
// is selected. Creates the user in Supabase Auth, inserts into the portal
// users table, and returns the invite link.
router.post('/invite-member', inviteMember);

export default router;
