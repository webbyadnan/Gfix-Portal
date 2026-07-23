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
// v2 is description-first: the user describes the problem and the AI writes the
// title. Minimum 10 chars keeps out junk like "fix bug".
export const generateTaskSchema = z.object({
  problem_description: z
    .string()
    .trim()
    .min(10, 'Please describe the task in at least 10 characters')
    .max(1000, 'Description is too long (max 1000 characters)'),
  language: z.enum(['en', 'ur']),
  assignee_id: z.string().optional(),
  project_id: z.string().optional(),
});

export type GenerateTaskResult = {
  title: string;
  priority: 'Low' | 'Medium' | 'High';
  description: string;
  requirements: string[];
  deadline_days: number;
};

// The AI's JSON must match this shape exactly (title is now AI-generated).
const aiResponseSchema = z.object({
  title: z.string().trim().min(3).max(120),
  priority: z.enum(['Low', 'Medium', 'High']),
  description: z.string().trim().min(1),
  requirements: z.array(z.string().trim().min(1)).min(1),
  deadline_days: z.number().int().positive().max(60),
});

// ── Rate limit: 20 generations per user per hour (in-memory) ─────────────────
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 60 * 60 * 1000;
const genHistory = new Map<string, number[]>();

function withinRateLimit(userId: string): boolean {
  const now = Date.now();
  const recent = (genHistory.get(userId) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    genHistory.set(userId, recent);
    return false;
  }
  recent.push(now);
  genHistory.set(userId, recent);
  return true;
}

// Fire-and-forget audit log — never blocks or fails the request.
function logGeneration(
  userId: string,
  language: string,
  input: object,
  output: object | null,
  latencyMs: number,
  success: boolean,
): void {
  prisma.aiGenerationLog
    .create({
      data: {
        userId,
        feature: 'task_generator',
        language,
        input: input as any,
        output: (output ?? undefined) as any,
        latencyMs,
        success,
      },
    })
    .catch((e: unknown) => console.error('[ai/generateTask] log failed:', e));
}

// Call Groq once and parse+validate its JSON output.
async function generateOnce(systemPrompt: string, problemDescription: string): Promise<GenerateTaskResult> {
  const content = await callGroq(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: problemDescription },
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

    const userId = req.userId!;
    if (!withinRateLimit(userId)) {
      res.status(429).json({ message: 'Too many generations — please wait a while and try again.' });
      return;
    }

    const { problem_description, language, assignee_id } = parsed.data;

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
    const logInput = { problem_description, assignee_id: assignee_id ?? null };
    const startedAt = Date.now();

    // Call the AI, retrying once on malformed JSON / validation failure.
    let result: GenerateTaskResult;
    try {
      try {
        result = await generateOnce(systemPrompt, problem_description);
      } catch (firstErr) {
        console.warn('[ai/generateTask] first attempt failed, retrying:', (firstErr as Error).message);
        result = await generateOnce(systemPrompt, problem_description);
      }
    } catch (genErr) {
      logGeneration(userId, language, logInput, null, Date.now() - startedAt, false);
      console.error('[ai/generateTask] generation failed:', (genErr as Error).message);
      res.status(200).json({ error: 'generation_failed' });
      return;
    }

    logGeneration(userId, language, logInput, result, Date.now() - startedAt, true);
    res.json(result);
  } catch (err) {
    console.error('[ai/generateTask]', err);
    // Never crash the form — surface a graceful, catchable error (200 by design).
    res.status(200).json({ error: 'generation_failed' });
  }
}
