import { Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { TaskStatus } from '@prisma/client';
import { callGroq } from '../lib/groq';
import { buildSystemPrompt } from '../lib/taskGeneratorPrompts';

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

// The AI's JSON must match this shape exactly.
const aiResponseSchema = z.object({
  priority: z.enum(['Low', 'Medium', 'High']),
  description: z.string().trim().min(1),
  requirements: z.array(z.string().trim().min(1)).min(1),
  deadline_days: z.number().int().positive().max(60),
});

// Call Groq once and parse+validate its JSON output.
async function generateOnce(systemPrompt: string, title: string): Promise<GenerateTaskResult> {
  const content = await callGroq(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: title },
    ],
    { temperature: 0.4, jsonMode: true },
  );
  const json = JSON.parse(content);
  return aiResponseSchema.parse(json);
}

// ── POST /api/ai/tasks/generate ──────────────────────────────────────────────
export async function generateTask(req: AuthRequest, res: Response): Promise<void> {
  try {
    const parsed = generateTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ message: 'Invalid input', errors: parsed.error.flatten() });
      return;
    }

    const { title, language, assignee_id } = parsed.data;

    // Context injection — if an assignee is chosen, feed their role + current
    // open-task load so the AI can size the deadline (overloaded => longer).
    let role = 'unknown';
    let openTaskCount = 0;
    if (assignee_id) {
      const assignee = await prisma.user.findUnique({
        where: { id: assignee_id },
        select: { role: true },
      });
      if (assignee) {
        role = assignee.role;
        openTaskCount = await prisma.task.count({
          where: { assigneeId: assignee_id, status: { notIn: [TaskStatus.DONE] } },
        });
      }
    }

    const systemPrompt = buildSystemPrompt(language, { role, openTaskCount });

    // Call the AI, retrying once on malformed JSON / validation failure.
    let result: GenerateTaskResult;
    try {
      result = await generateOnce(systemPrompt, title);
    } catch (firstErr) {
      console.warn('[ai/generateTask] first attempt failed, retrying:', (firstErr as Error).message);
      result = await generateOnce(systemPrompt, title);
    }

    res.json(result);
  } catch (err) {
    console.error('[ai/generateTask]', err);
    // Never crash the form — surface a graceful, catchable error (200 by design).
    res.status(200).json({ error: 'generation_failed' });
  }
}
