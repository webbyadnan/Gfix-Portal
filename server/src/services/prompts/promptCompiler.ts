import type { CanonicalSpec, ContentType, Medium } from './imageEnhancer';

// Deterministic — no AI. Takes the enhancer's canonical spec and assembles the
// final strings for a specific model. Flux reads T5 (natural language prose);
// SDXL reads CLIP (comma-separated tags, attention decays past ~40 tokens).
// Switching models re-compiles instantly with no second enhancer call.

export interface CompiledPrompt {
  prompt:          string;
  negativePrompt?: string;
}

// ── Medium phrasing ───────────────────────────────────────────────────────

const MEDIUM_PHRASE: Record<Medium, string> = {
  photographic:      'shot as a photograph',
  vector:            'as a flat vector illustration',
  flat_illustration: 'as a flat digital illustration',
  '3d_render':       'as a 3D render',
  painterly:         'as a digital painting',
  line_art:          'as clean line art',
};

const MEDIUM_TOKEN: Record<Medium, string> = {
  photographic:      'photograph, natural lighting',
  vector:            'flat vector art, clean shapes',
  flat_illustration: 'flat illustration, limited shading',
  '3d_render':       '3d render, soft global illumination',
  painterly:         'digital painting, visible brushwork',
  line_art:          'line art, single weight strokes',
};

// SDXL only. CLIP responds to these; Flux degrades on them. Deliberately no
// "masterpiece / 8k / award-winning" — those tokens are spread across so much
// training data that they now pull output toward generic stock imagery.
const QUALITY_ANCHORS: Record<Medium, string[]> = {
  photographic:      ['50mm lens', 'natural depth of field'],
  vector:            ['crisp edges', 'clean geometry'],
  flat_illustration: ['clean linework', 'even color blocking'],
  '3d_render':       ['soft shadows', 'clay material'],
  painterly:         ['textured canvas'],
  line_art:          ['high contrast', 'white background'],
};

// ── Negative prompt library (SDXL only) ───────────────────────────────────

const BASE_NEGATIVE = [
  'blurry', 'low resolution', 'jpeg artifacts', 'watermark', 'signature',
  'text', 'letters', 'logo overlay', 'cropped', 'out of frame',
];

const NEGATIVE_BY_MEDIUM: Record<Medium, string[]> = {
  photographic:      ['illustration', 'cartoon', 'painting', 'cgi',
                      'oversaturated', 'plastic skin', 'harsh flash'],
  vector:            ['photograph', 'gradient mesh', 'texture', 'noise',
                      'drop shadow', 'realistic'],
  flat_illustration: ['photograph', '3d render', 'realistic', 'heavy texture'],
  '3d_render':       ['flat', '2d', 'photograph', 'sketch'],
  painterly:         ['photograph', 'vector', 'flat color'],
  line_art:          ['color', 'shading', 'gradient', 'photograph'],
};

const NEGATIVE_IF_LIVING_SUBJECT = [
  'extra limbs', 'extra fingers', 'deformed hands', 'merged bodies',
  'mutated', 'disfigured face', 'asymmetric eyes',
];

const NEGATIVE_FOR_LOGO = [
  'photograph', 'realistic', 'background scene', 'shadow', '3d', 'bevel',
];

// Longer negative prompts start suppressing things you actually wanted.
const MAX_NEGATIVE_TOKENS = 25;

const LIVING_SUBJECT_WORDS = [
  'man', 'woman', 'men', 'women', 'person', 'people', 'boy', 'girl', 'child',
  'children', 'kid', 'baby', 'model', 'portrait', 'face', 'hand', 'crowd',
  'team', 'worker', 'customer', 'family', 'couple', 'dog', 'dogs', 'cat',
  'cats', 'horse', 'bird', 'animal', 'animals', 'puppy', 'kitten', 'cow',
  'goat', 'sheep', 'lion', 'tiger', 'elephant', 'fish',
];

/**
 * Anatomy negatives only help when something with anatomy is in frame — on a
 * product shot they waste tokens the model could spend elsewhere.
 */
function hasLivingSubject(spec: CanonicalSpec): boolean {
  const haystack = [spec.subject, ...spec.subject_details, spec.action_pose]
    .join(' ')
    .toLowerCase();
  return LIVING_SUBJECT_WORDS.some((w) => new RegExp(`\\b${w}\\b`).test(haystack));
}

/**
 * Splits on commas before deduping — several entries (medium tokens, subject
 * details) carry more than one token in a single string, and comparing the
 * whole string lets duplicates through.
 */
function dedupe(entries: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of entries) {
    for (const token of entry.split(',')) {
      const trimmed = token.trim();
      const key = trimmed.toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

export function buildNegative(spec: CanonicalSpec, contentType?: ContentType): string {
  const isLogo = contentType === 'logo';

  const tokens = [
    ...BASE_NEGATIVE,
    ...NEGATIVE_BY_MEDIUM[spec.medium],
    ...(isLogo ? NEGATIVE_FOR_LOGO : hasLivingSubject(spec) ? NEGATIVE_IF_LIVING_SUBJECT : []),
    ...spec.avoid,
  ];

  return dedupe(tokens).slice(0, MAX_NEGATIVE_TOKENS).join(', ');
}

// ── Compilers ─────────────────────────────────────────────────────────────

/**
 * Flux Schnell reads T5 — natural language sentences. No quality anchors, no
 * negative prompt, no tag soup: all three degrade it. See "Never send to Flux".
 */
export function compileForFlux(spec: CanonicalSpec): CompiledPrompt {
  const subject = [spec.subject, spec.subject_details.join(', ')]
    .filter(Boolean)
    .join(', ');

  const parts = [
    subject,
    spec.action_pose,
    spec.environment,
    spec.lighting,
    spec.color_palette.length ? `${spec.color_palette.join(' and ')} color palette` : '',
    MEDIUM_PHRASE[spec.medium],
    spec.style_modifiers.join(', '),
    spec.composition,
  ].filter(Boolean);

  return {
    prompt:         parts.join('. ') + '.',
    negativePrompt: undefined,
  };
}

/**
 * SDXL reads CLIP — comma-separated tags, subject first, attention decays fast.
 */
export function compileForSDXL(spec: CanonicalSpec, contentType?: ContentType): CompiledPrompt {
  const tokens = [
    spec.subject,
    ...spec.subject_details,
    spec.action_pose,
    spec.environment,
    spec.composition,
    spec.lighting,
    ...spec.color_palette,
    MEDIUM_TOKEN[spec.medium],
    ...spec.style_modifiers,
    spec.mood,
    ...QUALITY_ANCHORS[spec.medium],
  ].filter(Boolean);

  return {
    prompt:         dedupe(tokens).join(', '),
    negativePrompt: buildNegative(spec, contentType),
  };
}

/**
 * Dispatcher. Unknown model keys compile as Flux — prose degrades more
 * gracefully on a tag-reading model than tag soup does on a prose-reading one.
 */
export function compile(
  spec: CanonicalSpec,
  modelKey: string,
  contentType?: ContentType,
): CompiledPrompt {
  return modelKey === 'sdxl'
    ? compileForSDXL(spec, contentType)
    : compileForFlux(spec);
}
