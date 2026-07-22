import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthRequest } from '../middleware/auth';

// ── Access control ──────────────────────────────────────────────────────────
// Only Leaders, Operations Managers, and executives (CEO/MD) may generate tasks.
// "operations_manager" in the spec maps to this app's isOM flag.
const ALLOWED_ROLES = ['CEO', 'MD', 'LEADER'];

export function requireTaskGenAccess(req: AuthRequest, res: Response, next: NextFunction): void {
  const allowed = ALLOWED_ROLES.includes(req.userRole ?? '') || req.isOM === true;
  if (!allowed) {
    res.status(403).json({ message: 'Forbidden: you do not have access to AI task generation.' });
    return;
  }
  next();
}

// ── Request validation ──────────────────────────────────────────────────────
export const generateTaskSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(200),
  language: z.enum(['en', 'ur']),
  assignee_id: z.string().optional(),
  project_id: z.string().optional(),
});

export type GenerateTaskResult = {
  priority: 'Low' | 'Medium' | 'High';
  description: string;
  requirements: string[];
  deadline_days: number;
};

// ── POST /api/ai/tasks/generate ──────────────────────────────────────────────
// Step 1: validate input + role, return a MOCK result. Groq wiring comes later.
export async function generateTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const parsed = generateTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: 'Invalid input', errors: parsed.error.flatten() });
      return;
    }

    const { title } = parsed.data;

    // TEMPORARY mock — replaced by the real Groq call in a later step.
    const mock: GenerateTaskResult = {
      priority: 'Medium',
      description: `Mock generated description for "${title}". This will be replaced by AI output.`,
      requirements: [
        'Define the acceptance criteria',
        'Implement the change',
        'Test before submitting',
      ],
      deadline_days: 3,
    };

    res.json(mock);
  } catch (err) {
    console.error('[ai/generateTask]', err);
    // Never crash the form — surface a graceful, catchable error.
    res.status(200).json({ error: 'generation_failed' });
  }
}
