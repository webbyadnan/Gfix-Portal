import { prisma } from '../lib/prisma';
import { logger } from '../lib/logger';
import { putImage } from './imageStore';
import { getProvider, getDefaultProvider } from './imageProviders/registry';
import type { CanonicalJob } from './imageProviders/types';

export async function processJob(jobId: string): Promise<void> {
  try {
    const job = await prisma.generationJob.findUnique({ where: { id: jobId } });
    if (!job) {
      logger.warn({ jobId }, '[jobRunner] job not found');
      return;
    }

    await prisma.generationJob.update({
      where: { id: jobId },
      data:  { status: 'running' },
    });

    // requestedProvider may encode a model hint as "provider:modelId"
    const [providerKey = '', modelHint = ''] = (job.requestedProvider ?? '').split(':');

    const provider = providerKey
      ? (getProvider(providerKey) ?? getDefaultProvider())
      : getDefaultProvider();

    if (!provider) {
      await prisma.generationJob.update({
        where: { id: jobId },
        data: { status: 'failed', errorMessage: 'No image provider is configured. Add CF_ACCOUNT_ID and CF_WORKERS_AI_TOKEN to the server environment.', completedAt: new Date() },
      });
      return;
    }

    const canonicalJob: CanonicalJob = {
      prompt:         job.enhancedPrompt ?? job.rawInput,
      negativePrompt: job.negativePrompt ?? undefined,
      aspectRatio:    (job.aspectRatio ?? '1:1') as CanonicalJob['aspectRatio'],
      preferredModel: modelHint || undefined,
    };

    const result = await provider.generate(canonicalJob);

    // Held in memory and served as a data URI on the next poll — generated
    // images are view-once, so they are never uploaded or persisted.
    putImage(jobId, result.imageBuffer, result.mimeType);

    await prisma.generationJob.update({
      where: { id: jobId },
      data: {
        status:      'done',
        providerId:  result.providerId,
        modelId:     result.modelId,
        latencyMs:   result.latencyMs,
        costUnits:   result.costUnits ?? null,
        completedAt: new Date(),
      },
    });

    logger.info({ jobId, providerId: result.providerId, latencyMs: result.latencyMs }, '[jobRunner] done');
  } catch (err) {
    logger.error({ jobId, err }, '[jobRunner] failed');
    await prisma.generationJob.update({
      where: { id: jobId },
      data: {
        status:       'failed',
        errorMessage: err instanceof Error ? err.message : 'Generation failed.',
        completedAt:  new Date(),
      },
    }).catch(() => { /* ignore secondary DB failure */ });
  }
}
