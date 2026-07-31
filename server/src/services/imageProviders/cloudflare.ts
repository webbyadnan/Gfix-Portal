import type { ImageProvider, CanonicalJob, GenResult } from './types';
import { logger } from '../../lib/logger';

const CF_BASE = 'https://api.cloudflare.com/client/v4/accounts';

const MODELS = {
  'flux-schnell': '@cf/black-forest-labs/flux-1-schnell',
  sdxl:           '@cf/stabilityai/stable-diffusion-xl-base-1.0',
  dreamshaper:    '@cf/lykon/dreamshaper-8-lcm',
} as const;

type CfModelKey = keyof typeof MODELS;

function aspectToWH(ratio: string): { width: number; height: number } {
  switch (ratio) {
    case '16:9': return { width: 768, height: 432 };
    case '9:16': return { width: 432, height: 768 };
    case '4:5':  return { width: 512, height: 640 };
    case '3:2':  return { width: 768, height: 512 };
    default:     return { width: 512, height: 512 }; // 1:1
  }
}

async function callModel(modelKey: CfModelKey, body: object): Promise<Buffer> {
  const accountId = process.env.CF_ACCOUNT_ID!;
  const token     = process.env.CF_WORKERS_AI_TOKEN!;
  const model     = MODELS[modelKey];

  const res = await fetch(`${CF_BASE}/${accountId}/ai/run/${model}`, {
    method:  'POST',
    headers: {
      'Content-Type':  'application/json',
      Authorization:   `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Cloudflare AI ${res.status}: ${text.slice(0, 300)}`);
  }

  const contentType = res.headers.get('content-type') ?? '';

  if (contentType.includes('application/json')) {
    const json = (await res.json()) as any;
    const base64 = json?.result?.image ?? json?.image;
    if (!base64) throw new Error('Cloudflare: missing image field in JSON response');
    return Buffer.from(base64, 'base64');
  }

  return Buffer.from(await res.arrayBuffer());
}

export const cloudflareProvider: ImageProvider = {
  id:          'cloudflare',
  displayName: 'Cloudflare Workers AI',
  capabilities: {
    imageInput:     false,
    negativePrompt: true,
    maxResolution:  '768×768',
    aspectRatios:   ['1:1', '16:9', '9:16', '4:5', '3:2'],
    avgLatencyMs:   8000,
  },
  quota: { period: 'day', limit: 10_000, unit: 'neurons' },

  isConfigured() {
    return !!(process.env.CF_ACCOUNT_ID && process.env.CF_WORKERS_AI_TOKEN);
  },

  async generate(job: CanonicalJob): Promise<GenResult> {
    const start = Date.now();

    // Use the user's preferred model if valid; FLUX Schnell can't handle negative
    // prompts, so silently upgrade to SDXL when one is present.
    const preferred = (job.preferredModel ?? '') as CfModelKey;
    const preferredValid = preferred in MODELS;
    const modelKey: CfModelKey = preferredValid
      ? (job.negativePrompt && preferred === 'flux-schnell' ? 'sdxl' : preferred)
      : (job.negativePrompt ? 'sdxl' : 'flux-schnell');
    const { width, height } = aspectToWH(job.aspectRatio);

    let body: Record<string, unknown>;
    if (modelKey === 'flux-schnell') {
      body = { prompt: job.prompt, steps: job.steps ?? 4, width, height };
    } else {
      body = {
        prompt:          job.prompt,
        negative_prompt: job.negativePrompt,
        width,
        height,
        num_steps:       job.steps ?? 20,
      };
    }

    logger.info({ modelKey, promptSnippet: job.prompt.slice(0, 80) }, '[cloudflare] generating');

    const imageBuffer = await callModel(modelKey, body);

    return {
      imageBuffer,
      mimeType:   'image/png',
      providerId: 'cloudflare',
      modelId:    modelKey,
      latencyMs:  Date.now() - start,
    };
  },
};
