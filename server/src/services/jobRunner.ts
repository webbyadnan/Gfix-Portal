import { prisma } from '../lib/prisma';
import { imagekit } from '../lib/imagekit';
import { logger } from '../lib/logger';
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

    const upload = await imagekit.upload({
      file:     result.imageBuffer,
      fileName: `gen-${jobId}.png`,
      folder:   '/creative/generated',
    });

    await prisma.generationJob.update({
      where: { id: jobId },
      data: {
        status:      'done',
        outputUrl:   upload.url,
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
