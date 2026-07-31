export interface CanonicalJob {
  prompt: string;
  negativePrompt?: string;
  aspectRatio: '1:1' | '16:9' | '9:16' | '4:5' | '3:2';
  preferredModel?: string;
  referenceImages?: { mimeType: string; base64: string }[];
  seed?: number;
  steps?: number;
}

export interface GenResult {
  imageBuffer: Buffer;
  mimeType: string;
  providerId: string;
  modelId: string;
  latencyMs: number;
  costUnits?: number;
}

export interface ImageProvider {
  id: 'cloudflare' | 'gemini' | 'pollinations' | 'huggingface';
  displayName: string;
  capabilities: {
    imageInput: boolean;
    negativePrompt: boolean;
    maxResolution: string;
    aspectRatios: string[];
    avgLatencyMs: number;
  };
  quota: { period: 'day' | 'month'; limit: number; unit: string };
  isConfigured(): boolean;
  generate(job: CanonicalJob): Promise<GenResult>;
}
