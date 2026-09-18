import { Router } from 'express';
import { verifyToken } from '../middleware/auth';
import { summarizeTask, askTaskQuestion } from '../controllers/ai.controller';
import { generateTask, requireTaskGenAccess } from '../controllers/aiTaskGenerator.controller';
import { decomposeTask } from '../controllers/aiDecompose.controller';

const router = Router();

// We'll use verifyToken to ensure they are logged in. We don't restrict by role
// as anyone who can view the task should be able to summarize it.
router.use(verifyToken);

router.get('/tasks/:taskId/summary', summarizeTask);
router.post('/tasks/:taskId/ask', askTaskQuestion);
router.post('/decompose-task', decomposeTask);

// AI Task Generator — restricted to Leaders, OM, and executives.
router.post('/tasks/generate', requireTaskGenAccess, generateTask);

export { router as aiRoutes };
