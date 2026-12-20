import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Wand2, Image, Download, RefreshCw, AlertCircle,
  Sparkles, RotateCcw, Check, Info, ChevronDown,
} from 'lucide-react';
import PageShell from '../../components/layout/PageShell';
import { Button } from '../../components/ui/GButton';
import { GEmptyState } from '../../components/ui/GEmptyState';
import { creativeApi, type GenerationJob, type EnhancerResult, type ProviderInfo } from '../../api/creative';
import { getApiErrorMessage } from '../../lib/apiError';

// ── Injected CSS ──────────────────────────────────────────────────────────
const PAGE_CSS = `
  /* Chip base */
  .gcs-chip {
    display: inline-flex; align-items: center; justify-content: center;
    padding: 5px 13px; border-radius: 100px;
    border: 1.5px solid var(--border);
    background: var(--bg-surface-2);
    color: var(--text-secondary);
    font-size: 12px; font-weight: 500;
    cursor: pointer; user-select: none;
    transition: border-color 0.14s, background 0.14s, color 0.14s, transform 0.14s, box-shadow 0.14s;
    white-space: nowrap; outline: none;
  }
  .gcs-chip:hover {
    border-color: var(--accent);
    background: var(--accent-muted);
    color: var(--accent);
    transform: translateY(-1px);
    box-shadow: 0 2px 8px rgba(0,0,0,0.10);
  }
  .gcs-chip.active {
    border-color: var(--accent);
    background: var(--accent-muted);
    color: var(--accent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 15%, transparent);
  }
  .gcs-chip.active:hover {
    box-shadow: 0 2px 10px rgba(0,0,0,0.12), 0 0 0 3px color-mix(in srgb, var(--accent) 18%, transparent);
  }


  /* Aspect ratio mono chips */
  .gcs-ratio-chip {
    padding: 5px 12px; border-radius: 8px;
    border: 1.5px solid var(--border);
    background: var(--bg-surface-2);
    color: var(--text-secondary);
    font-size: 12px; font-weight: 500; font-family: var(--font-mono);
    cursor: pointer; user-select: none;
    transition: border-color 0.14s, background 0.14s, color 0.14s, box-shadow 0.14s;
    outline: none;
  }
  .gcs-ratio-chip:hover { border-color: var(--accent); color: var(--text-primary); }
  .gcs-ratio-chip.active {
    border-color: var(--accent); background: var(--accent-muted); color: var(--accent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 15%, transparent);
  }

  /* Generating animation */
  @keyframes cs-grad {
    0%   { background-position: 0% 50%; }
    50%  { background-position: 100% 50%; }
    100% { background-position: 0% 50%; }
  }
  @keyframes cs-scan {
    0%   { top: -3px; opacity: 0; }
    6%   { opacity: 1; }
    94%  { opacity: 0.7; }
    100% { top: calc(100% + 3px); opacity: 0; }
  }
  @keyframes cs-orb {
    0%   { transform: translateY(0) scale(1);     opacity: 0; }
    12%  { opacity: 0.9; }
    88%  { opacity: 0.35; }
    100% { transform: translateY(-110px) scale(0.15); opacity: 0; }
  }
  @keyframes cs-wand {
    0%, 100% { opacity: 0.55; transform: scale(0.94) rotate(-6deg); }
    50%       { opacity: 1;   transform: scale(1.06) rotate(6deg); }
  }
`;

// ── Constants ─────────────────────────────────────────────────────────────

const ASPECT_RATIOS = [
  { label: '1:1',  value: '1:1',  hint: 'Square'   },
  { label: '16:9', value: '16:9', hint: 'Landscape' },
  { label: '9:16', value: '9:16', hint: 'Portrait'  },
  { label: '4:5',  value: '4:5',  hint: 'Social'    },
  { label: '3:2',  value: '3:2',  hint: 'Photo'     },
];

const JOB_TYPES = [
  { value: 'social_post',   label: 'Social Post'  },
  { value: 'hero_image',    label: 'Hero Banner'  },
  { value: 'logo_concept',  label: 'Logo'         },
  { value: 'product_shot',  label: 'Product'      },
  { value: 'illustration',  label: 'Illustration' },
  { value: 'background',    label: 'Background'   },
  { value: 'mockup',        label: 'Mockup'       },
];

const MODELS = [
  { id: 'flux-schnell', label: 'Flux Schnell', desc: 'Fastest · default',  providerId: 'cloudflare' },
  { id: 'sdxl',         label: 'SDXL',         desc: 'HD quality · slower', providerId: 'cloudflare' },
  { id: 'dreamshaper',  label: 'Dreamshaper',  desc: 'Artistic style',      providerId: 'cloudflare' },
] as const;

type ModelId = typeof MODELS[number]['id'];

const EXAMPLE_PROMPTS = [
  { text: 'Minimal flat vector logo mark for a digital agency, geometric shapes, dark navy and electric blue, white background', type: 'logo_concept', ratio: '1:1' },
  { text: 'Hero banner background, abstract flowing gradients in amber and deep brown, modern minimalist, ultra-wide cinematic', type: 'hero_image',   ratio: '16:9' },
  { text: 'Product shot of a smartphone on a matte black surface, dramatic side lighting, glass reflections, premium commercial feel', type: 'product_shot', ratio: '4:5' },
  { text: 'Social media post graphic for a tech company, bold typography layout, coral and white palette, geometric grid pattern', type: 'social_post',  ratio: '1:1' },
];

const MAX_CHARS = 600;

// ── Generating animation ──────────────────────────────────────────────────

function AnimatedDots({ text, textStyle }: { text: string; textStyle?: React.CSSProperties }) {
  const [dots, setDots] = useState('.');
  useEffect(() => {
    const id = setInterval(() => setDots(d => (d.length >= 3 ? '.' : d + '.')), 500);
    return () => clearInterval(id);
  }, []);
  return <span style={textStyle}>{text}{dots}</span>;
}

function GeneratingAnimation({ job }: { job: GenerationJob | null }) {
  const status   = job?.status ?? 'pending';
  const stageIdx = status === 'running' ? 1 : 0;

  const particles = useMemo(
    () => Array.from({ length: 10 }, (_, i) => ({
      id:       i,
      left:     `${7 + i * 8.8}%`,
      delay:    i * 0.32,
      duration: 2.1 + (i % 4) * 0.55,
      size:     3 + (i % 3),
    })),
    [],
  );

  return (
    <div style={{ flex: 1, position: 'relative', overflow: 'hidden', minHeight: 380 }}>
      <div style={{
        position: 'absolute', inset: 0,
        background: 'linear-gradient(-45deg, #0c0c20, #16092e, #0a1630, #190a2e, #0c1820)',
        backgroundSize: '400% 400%',
        animation: 'cs-grad 7s ease infinite',
      }} />
      <div style={{
        position: 'absolute', inset: 0,
        backgroundImage:
          'linear-gradient(rgba(139,92,246,0.04) 1px, transparent 1px),' +
          'linear-gradient(90deg, rgba(139,92,246,0.04) 1px, transparent 1px)',
        backgroundSize: '48px 48px',
      }} />
      <div style={{
        position: 'absolute', left: 0, right: 0, height: 2,
        background: 'linear-gradient(90deg, transparent 0%, rgba(139,92,246,0.35) 15%, rgba(167,139,250,1) 50%, rgba(139,92,246,0.35) 85%, transparent 100%)',
        boxShadow: '0 0 20px 8px rgba(139,92,246,0.3), 0 0 60px 20px rgba(139,92,246,0.12)',
        animation: 'cs-scan 3s cubic-bezier(0.4,0,0.2,1) infinite',
      }} />
      {particles.map(p => (
        <div key={p.id} style={{
          position: 'absolute', bottom: '10%', left: p.left,
          width: p.size, height: p.size, borderRadius: '50%',
          background: 'rgba(167,139,250,0.85)',
          boxShadow: '0 0 8px 4px rgba(139,92,246,0.35)',
          animation: `cs-orb ${p.duration}s ease-out ${p.delay}s infinite`,
        }} />
      ))}
      <div style={{
        position: 'absolute', inset: 0,
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 22, padding: 36,
      }}>
        <div style={{
          width: 68, height: 68, borderRadius: '50%',
          background: 'rgba(139,92,246,0.1)',
          border: '1px solid rgba(139,92,246,0.28)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#c4b5fd', animation: 'cs-wand 2.2s ease-in-out infinite',
          backdropFilter: 'blur(12px)',
        }}>
          <Wand2 size={28} />
        </div>
        <div style={{ textAlign: 'center' }}>
          <AnimatedDots
            text={status === 'pending' ? 'Queued' : 'Painting your image'}
            textStyle={{ fontSize: 15, fontWeight: 600, color: '#e2d9f3', display: 'block', marginBottom: 6 }}
          />
          <span style={{ fontSize: 12, color: 'rgba(167,139,250,0.5)' }}>
            AI is generating — this takes 5–30 seconds
          </span>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          {(['Queued', 'Generating', 'Saving'] as const).map((stage, i) => {
            const isActive = i === stageIdx;
            const isDone   = i < stageIdx;
            return (
              <div key={stage} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{
                  padding: '3px 10px', borderRadius: 100, fontSize: 11,
                  fontWeight: isActive ? 600 : 400,
                  background: isActive ? 'rgba(139,92,246,0.2)' : isDone ? 'rgba(167,139,250,0.07)' : 'rgba(255,255,255,0.04)',
                  border: `1px solid ${isActive ? 'rgba(139,92,246,0.5)' : 'rgba(255,255,255,0.07)'}`,
                  color: isActive ? '#c4b5fd' : isDone ? 'rgba(167,139,250,0.45)' : 'rgba(255,255,255,0.2)',
                  transition: 'all 0.4s', display: 'flex', alignItems: 'center', gap: 4,
                }}>
                  {isDone && <Check size={9} />}{stage}
                </span>
                {i < 2 && <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.14)' }}>→</span>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────

type Phase = 'idle' | 'enhancing' | 'generating' | 'done' | 'failed';

export default function CreativeStudio() {
  // ── Form ─────────────────────────────────────────────────────────────
  const [prompt, setPrompt]           = useState('');
  const [jobType, setJobType]         = useState<string | null>(null);
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [modelId, setModelId]         = useState<ModelId>('flux-schnell');

  // ── Phase / result ────────────────────────────────────────────────────
  const [phase, setPhase]             = useState<Phase>('idle');
  const [job, setJob]                 = useState<GenerationJob | null>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);

  // ── Inline enhance ───────────────────────────────────────────────────
  const [enhancing, setEnhancing]           = useState(false);
  const [enhanceNotice, setEnhanceNotice]   = useState<string | null>(null);
  const [isEnhanced, setIsEnhanced]         = useState(false);
  const [enhancerResult, setEnhancerResult] = useState<EnhancerResult | null>(null);
  const originalPromptRef                   = useRef<string>('');
  const originalRatioRef                    = useRef<string>('1:1');

  // ── Providers (availability check) ───────────────────────────────────
  const [providers, setProviders] = useState<ProviderInfo[]>([]);
  useEffect(() => {
    creativeApi.listProviders().then(setProviders).catch(() => {});
  }, []);

  const cfConfigured = providers.find(p => p.id === 'cloudflare')?.configured ?? true;

  // ── Polling ───────────────────────────────────────────────────────────
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = useCallback(() => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  }, []);

  const startPolling = useCallback((jobId: string) => {
    stopPolling();
    pollRef.current = setInterval(async () => {
      try {
        const data = await creativeApi.pollJob(jobId);
        setJob(data);
        if (data.status === 'done') {
          stopPolling(); setPhase('done');
        } else if (data.status === 'failed') {
          stopPolling();
          setGenerateError(data.errorMessage ?? 'Generation failed.');
          setPhase('failed');
        }
      } catch { /* transient — keep polling */ }
    }, 1500);
  }, [stopPolling]);

  useEffect(() => () => stopPolling(), [stopPolling]);

  // ── Enhance prompt inline ─────────────────────────────────────────────
  async function handleEnhancePrompt() {
    if (!prompt.trim() || enhancing) return;
    originalPromptRef.current = prompt;
    originalRatioRef.current  = aspectRatio;
    setEnhancing(true);
    setEnhanceNotice(null);
    setIsEnhanced(false);

    try {
      const result = await creativeApi.enhance({
        rawInput:    prompt.trim(),
        jobType:     jobType ?? undefined,
        targetModel: modelId,
      });

      // The enhancer degrades to a pass-through rather than failing, so an
      // unenhanced spec is a normal outcome, not an error.
      if (!result.spec?.was_enhanced || !result.compiled?.prompt) {
        setEnhanceNotice('Enhancement unavailable — prompt unchanged.');
        return;
      }

      setPrompt(result.compiled.prompt);
      setEnhancerResult(result);
      setIsEnhanced(true);
      if (result.spec.aspect_ratio) setAspectRatio(result.spec.aspect_ratio);
      setEnhanceNotice(result.spec.count_warning || result.spec.text_warning || null);
    } catch {
      setEnhanceNotice('Enhancement unavailable — prompt unchanged.');
    } finally {
      setEnhancing(false);
    }
  }

  function handleUndoEnhance() {
    setPrompt(originalPromptRef.current);
    setAspectRatio(originalRatioRef.current);
    setIsEnhanced(false);
    setEnhancerResult(null);
    setEnhanceNotice(null);
  }

  // ── Generate ──────────────────────────────────────────────────────────
  const startGenerate = useCallback(async () => {
    if (!prompt.trim()) return;
    setPhase('generating');
    setJob(null);
    setGenerateError(null);

    const isEnhancedGen = isEnhanced && !!enhancerResult;

    try {
      const { jobId } = await creativeApi.generate({
        rawInput:       isEnhancedGen ? originalPromptRef.current : prompt.trim(),
        enhancedPrompt: isEnhancedGen ? prompt.trim() : undefined,
        negativePrompt: enhancerResult?.compiled.negativePrompt ?? undefined,
        aspectRatio,
        jobType:           jobType ?? undefined,
        requestedProvider: `cloudflare:${modelId}`,
        enhanceEnabled:    isEnhancedGen,
      });

      const initial = await creativeApi.pollJob(jobId);
      setJob(initial);

      if (initial.status === 'done')        { setPhase('done'); }
      else if (initial.status === 'failed') {
        setGenerateError(initial.errorMessage ?? 'Generation failed.');
        setPhase('failed');
      } else {
        startPolling(jobId);
      }
    } catch (err) {
      setGenerateError(getApiErrorMessage(err));
      setPhase('failed');
    }
  }, [prompt, aspectRatio, jobType, modelId, isEnhanced, enhancerResult, startPolling]);

  function handleRegenerate() {
    void startGenerate();
  }

  function handleDownload() {
    if (!job?.outputUrl) return;
    const a = document.createElement('a');
    a.href = job.outputUrl;
    a.download = `gfix-gen-${job.id.slice(-8)}.png`;
    a.target = '_blank'; a.rel = 'noopener noreferrer'; a.click();
  }

  function handleExampleClick(ex: typeof EXAMPLE_PROMPTS[0]) {
    setPrompt(ex.text);
    setJobType(ex.type);
    setAspectRatio(ex.ratio);
    setIsEnhanced(false);
    setEnhancerResult(null);
    setEnhanceNotice(null);
  }

  // ── Derived ───────────────────────────────────────────────────────────
  // Coerced because an unexpected API shape setting `prompt` to undefined
  // would otherwise throw on every subsequent render and blank the page.
  const promptText   = prompt ?? '';
  const isWorking    = phase === 'generating' || enhancing;
  const canGenerate  = !!promptText.trim() && !isWorking && phase !== 'enhancing';
  const canEnhance   = !!promptText.trim() && !enhancing && !isWorking;

  // ── Render ────────────────────────────────────────────────────────────
  return (
    <PageShell title="Creative Studio">
      <style>{PAGE_CSS}</style>

      <div style={{ display: 'flex', gap: 'var(--space-6)', alignItems: 'flex-start', flexWrap: 'wrap' }}>

        {/* ── Left: Composer ── */}
        <div style={{ flex: '1 1 360px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div style={{
            background: 'var(--bg-surface)', border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)', padding: 'var(--pad-card)',
            display: 'flex', flexDirection: 'column', gap: 20,
          }}>

            {/* Content type */}
            <div>
              <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 9 }}>
                Content type
              </p>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {JOB_TYPES.map(jt => (
                  <button
                    key={jt.value}
                    className={`gcs-chip${jobType === jt.value ? ' active' : ''}`}
                    onClick={() => setJobType(prev => prev === jt.value ? null : jt.value)}
                  >
                    {jt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Prompt textarea */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
                <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
                  Describe your image
                </label>
                <span style={{
                  fontSize: 11,
                  color: promptText.length > MAX_CHARS * 0.9 ? 'var(--danger)' : 'var(--text-tertiary)',
                }}>
                  {promptText.length} / {MAX_CHARS}
                </span>
              </div>
            <div className="fw fw--surface2">
              <textarea
                value={promptText}
                onChange={e => {
                  setPrompt(e.target.value.slice(0, MAX_CHARS));
                  if (isEnhanced) { setIsEnhanced(false); setEnhancerResult(null); }
                }}
                placeholder={'Describe what you want to create…\nآپ کیا بنانا چاہتے ہیں؟ (Urdu / Roman Urdu bhi chalta hai)'}
                rows={5}
                disabled={isWorking}
                style={{
                  width: '100%', padding: '10px 12px',
                  borderRadius: 'var(--radius-md)', border: '1px solid var(--border)',
                  background: 'var(--bg-surface-2)', color: 'var(--text-primary)',
                  fontFamily: 'var(--font-sans)', fontSize: 14, lineHeight: 1.6,
                  resize: 'vertical', outline: 'none', boxSizing: 'border-box',
                  transition: 'border-color 0.14s', opacity: isWorking ? 0.6 : 1,
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && canGenerate) void startGenerate();
                }}
              />
            </div>

              {/* Enhance row */}
              <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 10, minHeight: 28 }}>
                <button
                  onClick={() => void handleEnhancePrompt()}
                  disabled={!canEnhance}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                    padding: '4px 10px', borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border)',
                    background: 'var(--bg-surface-2)',
                    color: canEnhance ? 'var(--accent)' : 'var(--text-tertiary)',
                    fontSize: 12, fontWeight: 500,
                    cursor: canEnhance ? 'pointer' : 'not-allowed',
                    transition: 'all 0.14s',
                    opacity: canEnhance ? 1 : 0.5,
                  }}
                  onMouseEnter={e => { if (canEnhance) { e.currentTarget.style.background = 'var(--accent-muted)'; e.currentTarget.style.borderColor = 'var(--accent)'; } }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'var(--bg-surface-2)'; e.currentTarget.style.borderColor = 'var(--border)'; }}
                >
                  {enhancing
                    ? <><Sparkles size={12} style={{ animation: 'cs-wand 1.5s ease-in-out infinite' }} /> Enhancing…</>
                    : <><Sparkles size={12} /> Enhance Prompt</>
                  }
                </button>

                <AnimatePresence>
                  {isEnhanced && (
                    <motion.span
                      initial={{ opacity: 0, x: -4 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -4 }}
                      transition={{ duration: 0.18 }}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-tertiary)' }}
                    >
                      <Check size={11} style={{ color: 'var(--accent)' }} />
                      AI enhanced
                      <button
                        onClick={handleUndoEnhance}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: 3,
                          background: 'none', border: 'none', cursor: 'pointer',
                          color: 'var(--text-tertiary)', fontSize: 11, padding: '0 2px',
                        }}
                      >
                        <RotateCcw size={10} /> Undo
                      </button>
                    </motion.span>
                  )}
                  {enhanceNotice && !isEnhanced && (
                    <motion.span
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: 'var(--text-tertiary)' }}
                    >
                      <Info size={11} /> {enhanceNotice}
                    </motion.span>
                  )}
                </AnimatePresence>

                <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--text-tertiary)' }}>
                  ⌘ Enter to generate
                </span>
              </div>

              {/* Negative prompt notice (if enhancer added one) */}
              {isEnhanced && enhancerResult?.compiled.negativePrompt && (
                <div style={{
                  marginTop: 8, padding: '6px 10px', borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-surface-2)', border: '1px solid var(--border)',
                  fontSize: 11, color: 'var(--text-tertiary)',
                }}>
                  <strong style={{ color: 'var(--text-secondary)' }}>Negative:</strong>{' '}
                  {enhancerResult.compiled.negativePrompt}
                </div>
              )}
            </div>

            {/* Aspect ratio + Model — two columns */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>

              {/* Aspect ratio */}
              <div>
                <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 9 }}>
                  Aspect ratio
                </p>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                  {ASPECT_RATIOS.map(r => (
                    <button
                      key={r.value}
                      className={`gcs-ratio-chip${aspectRatio === r.value ? ' active' : ''}`}
                      onClick={() => setAspectRatio(r.value)}
                      title={r.hint}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Model */}
              <div>
                <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 9 }}>
                  Model
                </p>
                <div style={{ position: 'relative' }}>
                  <div className="fw fw--surface2">
                  <select
                    value={modelId}
                    onChange={e => setModelId(e.target.value as ModelId)}
                    disabled={!cfConfigured}
                    style={{
                      width: '100%',
                      appearance: 'none',
                      padding: '8px 32px 8px 12px',
                      borderRadius: 'var(--radius-md)',
                      border: '1.5px solid var(--border)',
                      background: 'var(--bg-surface-2)',
                      color: cfConfigured ? 'var(--text-primary)' : 'var(--text-tertiary)',
                      fontSize: 13, fontWeight: 500,
                      cursor: cfConfigured ? 'pointer' : 'not-allowed',
                      outline: 'none',
                      transition: 'border-color 0.14s',
                    }}
                    onFocus={e  => { if (cfConfigured) e.currentTarget.style.borderColor = 'var(--accent)'; }}
                    onBlur={e   => (e.currentTarget.style.borderColor = 'var(--border)')}
                  >
                    {MODELS.map(m => (
                      <option key={m.id} value={m.id}>
                        {m.label} — {m.desc}
                      </option>
                    ))}
                  </select>
                  </div>
                  <ChevronDown
                    size={14}
                    style={{
                      position: 'absolute', right: 10, top: '50%',
                      transform: 'translateY(-50%)',
                      pointerEvents: 'none',
                      color: 'var(--text-tertiary)',
                      zIndex: 2,
                    }}
                  />
                </div>
                {!cfConfigured && (
                  <p style={{ fontSize: 11, color: 'var(--danger)', marginTop: 5 }}>
                    Cloudflare not configured — models unavailable
                  </p>
                )}
              </div>

            </div>

            {/* Error */}
            {generateError && phase !== 'failed' && (
              <div style={{
                padding: '10px 12px', borderRadius: 'var(--radius-md)',
                background: 'rgba(220,38,38,0.08)', border: '1px solid var(--danger)',
                color: 'var(--danger)', fontSize: 13,
                display: 'flex', gap: 8, alignItems: 'flex-start',
              }}>
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                {generateError}
              </div>
            )}

            {/* Generate button */}
            <Button
              variant="primary" size="md" fullWidth
              disabled={!canGenerate}
              loading={phase === 'generating'}
              onClick={() => void startGenerate()}
            >
              <Wand2 size={16} style={{ marginRight: 6 }} />
              {phase === 'generating' ? 'Generating…' : 'Generate'}
            </Button>
          </div>

          {/* Example prompts */}
          {phase === 'idle' && !job && (
            <div style={{
              background: 'var(--bg-surface)', border: '1px solid var(--border)',
              borderRadius: 'var(--radius-lg)', padding: 'var(--pad-card)',
            }}>
              <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 10 }}>
                Try an example
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {EXAMPLE_PROMPTS.map((ex, i) => (
                  <button
                    key={i}
                    onClick={() => handleExampleClick(ex)}
                    style={{
                      textAlign: 'left', padding: '8px 10px',
                      borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)',
                      background: 'transparent', color: 'var(--text-secondary)',
                      fontSize: 12, lineHeight: 1.5, cursor: 'pointer',
                      transition: 'background 0.14s', fontFamily: 'var(--font-sans)',
                    }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-surface-2)')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                  >
                    <Sparkles size={10} style={{ marginRight: 6, color: 'var(--accent)', verticalAlign: 'middle' }} />
                    {ex.text.length > 90 ? ex.text.slice(0, 90) + '…' : ex.text}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ── Right: Result ── */}
        <div style={{ flex: '1 1 420px', minWidth: 0 }}>
          <div style={{
            background: 'var(--bg-surface)', border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)', overflow: 'hidden',
            minHeight: 420, display: 'flex', flexDirection: 'column',
          }}>

            {/* Generating */}
            {phase === 'generating' && <GeneratingAnimation job={job} />}

            {/* Done */}
            {phase === 'done' && job?.outputUrl && (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <img
                  src={job.outputUrl}
                  alt={job.rawInput}
                  style={{ width: '100%', display: 'block', objectFit: 'contain', maxHeight: 540 }}
                />
                <div style={{
                  padding: '12px 16px', borderTop: '1px solid var(--border)',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  gap: 12, flexWrap: 'wrap',
                }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    {job.providerId && (
                      <span style={{
                        padding: '3px 8px', borderRadius: 'var(--radius-sm)',
                        background: 'var(--accent-muted)', color: 'var(--accent)',
                        fontSize: 11, fontWeight: 600,
                      }}>
                        {job.providerId} · {job.modelId}
                      </span>
                    )}
                    {job.enhancedPrompt && (
                      <span style={{
                        padding: '3px 8px', borderRadius: 'var(--radius-sm)',
                        background: 'rgba(139,92,246,0.08)', color: 'var(--accent)',
                        fontSize: 11, fontWeight: 500,
                        display: 'flex', alignItems: 'center', gap: 4,
                      }}>
                        <Sparkles size={10} /> AI enhanced
                      </span>
                    )}
                    {job.latencyMs != null && (
                      <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                        {(job.latencyMs / 1000).toFixed(1)}s
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Button variant="ghost" size="sm" onClick={handleRegenerate}>
                      <RefreshCw size={14} style={{ marginRight: 4 }} /> Regenerate
                    </Button>
                    <Button variant="ghost" size="sm" onClick={handleDownload}>
                      <Download size={14} style={{ marginRight: 4 }} /> Download
                    </Button>
                  </div>
                </div>
                <details style={{ padding: '8px 16px 12px', borderTop: '1px solid var(--border)' }}>
                  <summary style={{ fontSize: 12, color: 'var(--text-tertiary)', cursor: 'pointer', userSelect: 'none' }}>
                    {job.enhancedPrompt ? 'Enhanced prompt used' : 'Prompt used'}
                  </summary>
                  <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6, lineHeight: 1.6 }}>
                    {job.enhancedPrompt ?? job.rawInput}
                  </p>
                  {job.enhancedPrompt && (
                    <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 6, lineHeight: 1.5 }}>
                      <strong>Original:</strong> {job.rawInput}
                    </p>
                  )}
                  {job.negativePrompt && (
                    <p style={{ fontSize: 11, color: 'var(--text-tertiary)', marginTop: 4, lineHeight: 1.5 }}>
                      <strong>Negative:</strong> {job.negativePrompt}
                    </p>
                  )}
                </details>
              </div>
            )}

            {/* Failed */}
            {phase === 'failed' && (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 40 }}>
                <div style={{
                  width: 56, height: 56, borderRadius: '50%',
                  background: 'rgba(220,38,38,0.08)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  color: 'var(--danger)',
                }}>
                  <AlertCircle size={26} />
                </div>
                <div style={{ textAlign: 'center' }}>
                  <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>
                    Generation failed
                  </p>
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)', maxWidth: 320 }}>
                    {generateError ?? job?.errorMessage ?? 'An unexpected error occurred.'}
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={handleRegenerate}>
                  <RefreshCw size={14} style={{ marginRight: 4 }} /> Try again
                </Button>
              </div>
            )}

            {/* Empty */}
            {(phase === 'idle') && !job && (
              <GEmptyState
                icon={Image}
                title="Your image will appear here"
                description="Describe what you want, choose a content type, and hit Generate."
              />
            )}

          </div>
        </div>

      </div>
    </PageShell>
  );
}
