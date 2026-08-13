/**
 * Pakistan Independence Day intro — shared constants and geometry.
 *
 * Kept framework-free so both the canvas particle system and the React
 * typography layer read from one timeline. When the two drift the effect
 * falls apart: the light sweep has to hit a crescent that is already formed,
 * and "79" has to land after the sweep, not during it.
 */

/** 14 August 1947 — the date being commemorated. */
export const FOUNDING_YEAR = 1947;

/** The anniversary this build celebrates. */
export const EVENT_YEAR = 2026;

/**
 * Derived, never hardcoded. 2026 - 1947 = 79. Computing it means next year's
 * build says 80 without anyone remembering to edit a string.
 */
export const ANNIVERSARY = EVENT_YEAR - FOUNDING_YEAR;

/** sessionStorage key. Matches the existing `gfix-*` convention. */
export const SESSION_KEY = `gfix-independence-${EVENT_YEAR}`;

/**
 * Master timeline in milliseconds from intro start. Total run ≈ 10s.
 *
 * Phases deliberately overlap — the crescent is still tightening while the
 * sweep begins, and the numeral starts before the sweep finishes. Strictly
 * sequential steps read as a slideshow rather than a single continuous move.
 *
 * The long stretch is `converge` → `formed` (2.7s). That is the shot worth
 * holding: scaling every phase up equally would just make the text linger,
 * which reads as a stall rather than as deliberate pacing.
 */
export const T = {
  /** Backdrop begins darkening. */
  overlayIn: 0,
  /** Particles fade in, scattered across the viewport. */
  particlesIn: 300,
  /** Particles begin travelling toward their shape targets. */
  converge: 1100,
  /** Crescent + star fully resolved. */
  formed: 3800,
  /** Green light streak crosses the symbol. */
  sweep: 4100,
  /** "79" */
  numeral: 4700,
  /** "YEARS OF PAKISTAN" */
  title: 5400,
  /** "14 AUGUST 1947 — 2026" */
  date: 6050,
  /** "PAKISTAN ZINDABAD" */
  zindabad: 6750,
  /** Greeting + attribution. */
  credit: 7400,
  /** Particles scatter outward. */
  disperse: 8800,
  /**
   * Whole overlay fades. Leaves the credit fully settled for ~0.9s before
   * anything starts leaving — a name that fades while still arriving reads as
   * a glitch rather than a sign-off.
   */
  overlayOut: 9450,
  /** Unmount. */
  done: 10000,
} as const;

/** Duration of the sweep's travel across the symbol. */
export const SWEEP_MS = 1150;

/**
 * Palette.
 *
 * Pakistan green (#01411C) is extremely dark — on the portal's dark surface
 * (#0B0D10) a particle painted with it is invisible. So the flag green is used
 * for depth (gradients, the atmospheric wash) while the particles and sweep use
 * progressively brighter emeralds that still read as the same hue family.
 */
export const COLORS = {
  /** Flag green — atmosphere and gradient depth only. */
  flag: '#01411C',
  deep: '#062A17',
  /** Particle green — bright enough to survive on both themes. */
  particle: '#1FA463',
  /** Sweep / bloom highlight. */
  glow: '#3EE38A',
  white: '#FFFFFF',
} as const;

/** Pakistan Standard Time — UTC+5, no DST (abolished in 2009). */
const PKT_OFFSET_MS = 5 * 60 * 60 * 1000;

/**
 * True on 14 August of the event year **in Pakistan**, not in the viewer's own
 * timezone.
 *
 * This is the difference between a shared national moment and a rolling
 * 48-hour window: on a local-date check a colleague in London would still be
 * getting the intro three hours after it was already the 15th in Karachi, and
 * one further east would get it while Pakistan was still on the 13th. The
 * occasion is Pakistan's, so Pakistan's calendar decides — everyone sees it
 * during the same 24 hours, wherever they are.
 */
export function isIndependenceDay(now: Date = new Date()): boolean {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Karachi',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(now);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    // formatToParts reports a 1-based month, unlike Date#getMonth.
    return get('year') === EVENT_YEAR && get('month') === 8 && get('day') === 14;
  } catch {
    // Runtimes built without full ICU data can reject a named timezone. The
    // fixed offset is exact for PKT, so this loses nothing.
    const pkt = new Date(now.getTime() + PKT_OFFSET_MS);
    return pkt.getUTCFullYear() === EVENT_YEAR && pkt.getUTCMonth() === 7 && pkt.getUTCDate() === 14;
  }
}

/**
 * Whether the intro should run for this page load.
 *
 * Preview mode (`VITE_INDEPENDENCE_PREVIEW=true` in client/.env.local) bypasses
 * the date check so the animation can be reviewed any day of the year, but
 * still respects the session flag so it doesn't replay on every navigation.
 * The flag is a build-time literal, so it is stripped from production bundles.
 */
export function shouldPlayIntro(): boolean {
  if (typeof window === 'undefined') return false;

  const preview = import.meta.env.VITE_INDEPENDENCE_PREVIEW === 'true';
  if (!preview && !isIndependenceDay()) return false;

  try {
    if (window.sessionStorage.getItem(SESSION_KEY) === 'shown') return false;
  } catch {
    /* Private mode / blocked storage — better to play it than to crash. */
  }
  return true;
}

/** Called once the intro finishes so route changes don't replay it. */
export function markIntroShown(): void {
  try {
    window.sessionStorage.setItem(SESSION_KEY, 'shown');
  } catch {
    /* Non-fatal: worst case it replays on the next navigation this session. */
  }
}

// ── Geometry ────────────────────────────────────────────────────────────────

export interface Point {
  x: number;
  y: number;
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  rotation: number,
): void {
  const spikes = 5;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = rotation + (i * Math.PI) / spikes;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * Rasterises the crescent + star once, then reads back the filled pixels to use
 * as particle destinations.
 *
 * Sampling a real drawing rather than hand-writing a point list means the shape
 * is defined by the same maths that would render it — the crescent is a genuine
 * boolean subtraction of two circles (`destination-out`), exactly as on the
 * flag, instead of an approximated arc that looks subtly wrong at the horns.
 */
export function sampleCrescentStar(box: number, step = 2): Point[] {
  const canvas = document.createElement('canvas');
  canvas.width = box;
  canvas.height = box;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];

  const cx = box * 0.44;
  const cy = box * 0.54;
  const R = box * 0.30;

  // The flag's crescent is tilted; upright reads as a moon icon, not the flag.
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-Math.PI / 10);
  ctx.translate(-cx, -cy);

  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fill();

  // Subtracting a near-equal, slightly offset disc is what leaves the crescent.
  // The relationship that matters is thickness = R + offset - cutRadius: with a
  // cut disc much smaller than the outer one you get a fat banana, not a
  // crescent. These values give ~0.32R of limb and long, properly pointed horns.
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.arc(cx + R * 0.24, cy - R * 0.06, R * 0.92, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();

  // Star nests in the crescent's opening, up and to the right as on the flag.
  // fillStyle is re-set because restore() above reverted it to the default
  // black — only the alpha channel is sampled, so that was invisible rather
  // than broken, which is exactly the kind of thing that bites later.
  ctx.fillStyle = '#fff';
  drawStar(ctx, box * 0.605, box * 0.425, box * 0.092, box * 0.038, -Math.PI / 2 + 0.25);

  const { data } = ctx.getImageData(0, 0, box, box);
  const points: Point[] = [];
  for (let y = 0; y < box; y += step) {
    for (let x = 0; x < box; x += step) {
      // Alpha channel of the pixel — anything mostly-opaque is inside the shape.
      if (data[(y * box + x) * 4 + 3] > 128) {
        points.push({ x: x / box - 0.5, y: y / box - 0.5 });
      }
    }
  }
  return points;
}

// ── Easing ──────────────────────────────────────────────────────────────────

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Matches --ease-out / EASE_OUT in lib/motion.ts: fast out, long settle. */
export const easeOutExpo = (t: number): number => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));

/** Gentle acceleration then deceleration — used for the convergence travel. */
export const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/** Fisher–Yates, seeded externally by Math.random. */
export function shuffle<T>(arr: T[]): T[] {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
