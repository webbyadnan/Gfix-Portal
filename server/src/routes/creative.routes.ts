import { Router } from 'express';
import { verifyToken, type AuthRequest } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { processJob } from '../services/jobRunner';
import { listProviders } from '../services/imageProviders/registry';
import { callGroq } from '../lib/groq';
import {
  IMAGE_ENHANCER_SYSTEM_PROMPT,
  CanonicalSpecSchema,
  ENHANCER_FALLBACK,
  type ContentType,
} from '../services/prompts/imageEnhancer';
import { compile } from '../services/prompts/promptCompiler';
import { getImageDataUrl } from '../services/imageStore';

const router = Router();
router.use(verifyToken);

const VALID_RATIOS = ['1:1', '16:9', '9:16', '4:5', '3:2'];

// The UI's job-type chips predate the v2 content types and use different names.
const JOB_TYPE_TO_CONTENT_TYPE: Record<string, ContentType> = {
  social_post:  'social_post',
  hero_image:   'hero_banner',
  logo_concept: 'logo',
  product_shot: 'product',
  illustration: 'illustration',
  background:   'background',
  mockup:       'mockup',
};

// GET /api/creative/providers
router.get('/providers', (_req, res) => {
  res.json(listProviders());
});

// POST /api/creative/enhance
router.post('/enhance', async (req: AuthRequest, res) => {
  const { rawInput, jobType, targetModel } = req.body as {
    rawInput?:    string;
    jobType?:     string;
    targetModel?: string;
  };

  if (!rawInput?.trim()) {
    res.status(400).json({ message: 'rawInput is required' });
    return;
  }

  const contentType = jobType ? JOB_TYPE_TO_CONTENT_TYPE[jobType] : undefined;
  const model       = targetModel ?? 'flux-schnell';

  const userContent = JSON.stringify({
    RAW_INPUT:      rawInput.trim(),
    CONTENT_TYPE:   contentType ?? 'social_post',
    BRAND_PROFILE:  null,
    HAS_REFERENCES: false,
    TARGET_MODEL:   model,
  });

  try {
    const raw = await Promise.race([
      callGroq(
        [
          { role: 'system', content: IMAGE_ENHANCER_SYSTEM_PROMPT },
          { role: 'user',   content: userContent },
        ],
        // Enhancement is a formatting task, not a creative one — higher
        // temperature drifts away from the user's intent.
        { model: 'llama-3.1-8b-instant', temperature: 0.3, jsonMode: true, maxTokens: 900 },
      ),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Enhancer timeout')), 8000),
      ),
    ]);

    // Strip ```json fences defensively
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    const parsed  = JSON.parse(cleaned);
    const spec    = CanonicalSpecSchema.parse(parsed);

    // The spec is the source of truth; `compiled` is what the user reviews and
    // what the selected model will actually receive.
    res.json({ spec, compiled: compile(spec, model, contentType) });
  } catch (err) {
    // Never block generation — return a graceful fallback
    console.warn('[creative/enhance] fallback:', err instanceof Error ? err.message : err);
    const spec = ENHANCER_FALLBACK(rawInput.trim());
    res.json({ spec, compiled: compile(spec, model, contentType) });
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
      // Scoped to the owner — the response now carries the image bytes
      // themselves, not just metadata.
      where: { id, userId: req.userId! },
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

    // The image lives in memory, not storage — hand it over as a data URI so
    // the client can render and download it without a hosted URL.
    res.json({ ...job, outputUrl: getImageDataUrl(job.id) ?? job.outputUrl });
  } catch (err) {
    next(err);
  }
});

export default router;
