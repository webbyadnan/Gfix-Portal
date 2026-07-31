import { apiClient } from './client';

// ── Request types ─────────────────────────────────────────────────────────

export interface EnhanceRequest {
  rawInput: string;
  jobType?: string;
}

export interface GenerateRequest {
  rawInput:           string;
  enhancedPrompt?:    string;
  negativePrompt?:    string;
  aspectRatio?:       string;
  jobType?:           string;
  enhanceEnabled?:    boolean;
  requestedProvider?: string; // may encode model as "provider:modelId"
}

// ── Response types ────────────────────────────────────────────────────────

export interface EnhancerResult {
  enhanced_prompt:     string;
  negative_prompt:     string | null | undefined;
  aspect_ratio:        '1:1' | '16:9' | '9:16' | '4:5' | '3:2' | null | undefined;
  style_tags:          string[];
  suggested_provider:  string | null | undefined;
  suggested_model:     string | null | undefined;
  was_enhanced:        boolean;
  text_warning:        string | null | undefined;
  needs_clarification: string | null | undefined;
}

export interface GenerationJob {
  id:              string;
  status:          'pending' | 'running' | 'done' | 'failed';
  outputUrl:       string | null;
  errorMessage:    string | null;
  providerId:      string | null;
  modelId:         string | null;
  latencyMs:       number | null;
  rawInput:        string;
  enhancedPrompt:  string | null;
  negativePrompt:  string | null;
  aspectRatio:    string;
  jobType:        string | null;
  enhanceEnabled: boolean;
  createdAt:      string;
  completedAt:     string | null;
}

export interface ProviderInfo {
  id:          string;
  displayName: string;
  capabilities: {
    imageInput:     boolean;
    negativePrompt: boolean;
    maxResolution:  string;
    aspectRatios:   string[];
    avgLatencyMs:   number;
  };
  quota:       { period: string; limit: number; unit: string };
  configured:  boolean;
}

// ── API calls ─────────────────────────────────────────────────────────────

export const creativeApi = {
  enhance: (data: EnhanceRequest): Promise<EnhancerResult> =>
    apiClient.post('/api/creative/enhance', data).then(r => r.data),

  generate: (data: GenerateRequest): Promise<{ jobId: string }> =>
    apiClient.post('/api/creative/generate', data).then(r => r.data),

  pollJob: (jobId: string): Promise<GenerationJob> =>
    apiClient.get(`/api/creative/jobs/${jobId}`).then(r => r.data),

  listProviders: (): Promise<ProviderInfo[]> =>
    apiClient.get('/api/creative/providers').then(r => r.data),
};
