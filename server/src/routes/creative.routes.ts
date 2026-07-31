import { Router } from 'express';
import { verifyToken, type AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { processJob } from '../services/jobRunner';
import { listProviders } from '../services/imageProviders/registry';
import { callGroq } from '../lib/groq';
import {
  IMAGE_ENHANCER_SYSTEM_PROMPT,
  EnhancerSchema,
  ENHANCER_FALLBACK,
} from '../services/prompts/imageEnhancer';

const router = Router();
router.use(verifyToken);

const VALID_RATIOS = ['1:1', '16:9', '9:16', '4:5', '3:2'];

// GET /api/creative/providers
router.get('/providers', (_req, res) => {
  res.json(listProviders());
});

// POST /api/creative/enhance
router.post('/enhance', async (req: AuthRequest, res) => {
  const { rawInput, jobType } = req.body as { rawInput?: string; jobType?: string };

  if (!rawInput?.trim()) {
    res.status(400).json({ message: 'rawInput is required' });
    return;
  }

  const userContent = JSON.stringify({
    RAW_INPUT:      rawInput.trim(),
    JOB_TYPE:       jobType ?? 'general',
    HAS_REFERENCES: false,
  });

  try {
    const raw = await Promise.race([
      callGroq(
        [
          { role: 'system', content: IMAGE_ENHANCER_SYSTEM_PROMPT },
          { role: 'user',   content: userContent },
        ],
        { model: 'llama-3.1-8b-instant', temperature: 0.4, jsonMode: true, maxTokens: 600 },
      ),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Enhancer timeout')), 8000),
      ),
    ]);

    // Strip ```json fences defensively
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    const parsed   = JSON.parse(cleaned);
    const result   = EnhancerSchema.parse(parsed);
    res.json(result);
  } catch (err) {
    // Never block generation — return a graceful fallback
    console.warn('[creative/enhance] fallback:', err instanceof Error ? err.message : err);
    res.json(ENHANCER_FALLBACK(rawInput.trim()));
  }
});

// POST /api/creative/generate
router.post('/generate', async (req: AuthRequest, res) => {
  try {
    const {
      rawInput,
      enhancedPrompt,
      negativePrompt,
      aspectRatio     = '1:1',
      jobType,
      enhanceEnabled  = false,
      requestedProvider,
    } = req.body as {
      rawInput:           string;
      enhancedPrompt?:    string;
      negativePrompt?:    string;
      aspectRatio?:       string;
      jobType?:           string;
      enhanceEnabled?:    boolean;
      requestedProvider?: string;
    };

    if (!rawInput?.trim()) {
      res.status(400).json({ message: 'rawInput is required' });
      return;
    }

    const ratio = VALID_RATIOS.includes(aspectRatio) ? aspectRatio : '1:1';

    const job = await prisma.generationJob.create({
      data: {
        userId:            req.userId!,
        rawInput:          rawInput.trim(),
        enhancedPrompt:    enhancedPrompt?.trim() ?? null,
        negativePrompt:    negativePrompt?.trim() ?? null,
        aspectRatio:       ratio,
        jobType:           jobType ?? null,
        enhanceEnabled,
        requestedProvider: requestedProvider ?? null,
        status:            'pending',
      },
      select: { id: true },
    });

    setImmediate(() => processJob(job.id));

    res.json({ jobId: job.id });
  } catch (err) {
    console.error('[creative/generate]', err);
    res.status(500).json({ message: err instanceof Error ? err.message : 'Internal server error' });
  }
});

// GET /api/creative/jobs/:id
router.get('/jobs/:id', async (req: AuthRequest, res, next) => {
  try {
    const id = req.params['id'] as string;
    const job = await prisma.generationJob.findFirst({
      where: { id },
      select: {
        id: true, status: true, outputUrl: true, errorMessage: true,
        providerId: true, modelId: true, latencyMs: true,
        rawInput: true, enhancedPrompt: true, negativePrompt: true,
        aspectRatio: true, jobType: true, enhanceEnabled: true,
        createdAt: true, completedAt: true,
      },
    });

    if (!job) {
      res.status(404).json({ message: 'Job not found' });
      return;
    }

    res.json(job);
  } catch (err) {
    next(err);
  }
});

export default router;
