import { useEffect, useRef } from 'react';
import {
  COLORS,
  T,
  SWEEP_MS,
  clamp01,
  easeInOutCubic,
  easeOutExpo,
  lerp,
  sampleCrescentStar,
  shuffle,
} from './independence-utils';

interface Particle {
  /** Scatter origin. */
  sx: number;
  sy: number;
  /** Destination on the crescent/star. */
  tx: number;
  ty: number;
  /** Unit vector used when the formation breaks apart. */
  dx: number;
  dy: number;
  size: number;
  /** Staggers arrival so the shape resolves progressively, not all at once. */
  delay: number;
  /** 0 = white, 1 = green. Mostly white so the symbol stays legible. */
  green: number;
  /** Pre-formation drift. */
  driftX: number;
  driftY: number;
  twinkle: number;
}

/**
 * Builds a soft radial dot once and blits it per particle.
 *
 * The obvious implementation — `arc()` + `shadowBlur` per particle — repaints a
 * blur kernel hundreds of times per frame and drops the whole animation to a
 * crawl on mid-range phones. Drawing the glow once into an offscreen canvas and
 * then using `drawImage` turns each particle into a cheap textured quad.
 */
function makeSprite(color: string, size = 64): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const r = size / 2;
  const g = ctx.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, color);
  g.addColorStop(0.35, color);
  g.addColorStop(1, 'transparent');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(r, r, r, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

interface Props {
  /** performance.now() baseline shared with the typography layer. */
  startedAt: number;
  /**
   * The empty flex box the typography layer reserves above itself. The symbol
   * is drawn to fill it.
   *
   * Deriving the position from real layout rather than from viewport maths is
   * what keeps the crescent off the text at every window size: the spacer
   * absorbs whatever room is left once the type is placed, so on a short
   * laptop the symbol simply gets smaller instead of overlapping "79".
   */
  symbolRef: React.RefObject<HTMLDivElement | null>;
}

export default function IndependenceCanvas({ startedAt, symbolRef }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let particles: Particle[] = [];
    let raf = 0;

    const whiteSprite = makeSprite('rgba(255,255,255,1)');
    const greenSprite = makeSprite(COLORS.glow);

    const isMobile = window.innerWidth < 768;
    // Mobile gets a third of the particles: the shape still reads clearly at
    // this density, and the fill rate is what actually costs frames on a phone.
    const COUNT = isMobile ? 55 : 150;

    function build() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas!.width = Math.floor(width * dpr);
      canvas!.height = Math.floor(height * dpr);
      canvas!.style.width = `${width}px`;
      canvas!.style.height = `${height}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Fill the reserved box, capped so the crescent stays a focal point on a
      // large monitor rather than sprawling across it. Falling back to the
      // upper-middle of the viewport keeps this correct if the ref is somehow
      // not attached yet.
      const rect = symbolRef.current?.getBoundingClientRect();
      const cx = rect ? rect.left + rect.width / 2 : width / 2;
      const cy = rect ? rect.top + rect.height / 2 : height * 0.34;
      const box = rect
        ? Math.max(140, Math.min(Math.min(rect.width, rect.height) * 0.92, 420))
        : Math.min(Math.min(width, height) * 0.46, 420);
      const shape = shuffle(sampleCrescentStar(180, 2));

      particles = Array.from({ length: COUNT }, (_, i) => {
        const target = shape[i % shape.length];
        const tx = cx + target.x * box;
        const ty = cy + target.y * box;

        // Scatter from a ring outside the symbol so convergence reads as an
        // inward gathering rather than a random shuffle.
        const a = Math.random() * Math.PI * 2;
        const spread = Math.max(width, height) * (0.35 + Math.random() * 0.45);
        return {
          sx: cx + Math.cos(a) * spread,
          sy: cy + Math.sin(a) * spread * 0.8,
          tx,
          ty,
          dx: Math.cos(a),
          dy: Math.sin(a),
          size: (isMobile ? 1.6 : 2) + Math.random() * (isMobile ? 2.2 : 3),
          // Wide stagger against the long convergence window: particles arrive
          // over ~0.5s rather than landing as one block, so the shape knits
          // together instead of snapping into place.
          delay: Math.random() * 700,
          green: Math.random() < 0.32 ? 1 : 0,
          driftX: (Math.random() - 0.5) * 40,
          driftY: (Math.random() - 0.5) * 40,
          twinkle: Math.random() * Math.PI * 2,
        };
      });
    }

    function frame(now: number) {
      const t = now - startedAt;
      ctx!.clearRect(0, 0, width, height);

      // Sweep position, normalised across the symbol's width.
      const sweepP = clamp01((t - T.sweep) / SWEEP_MS);
      const sweepX = lerp(-width * 0.15, width * 1.15, easeOutExpo(sweepP));
      const sweepLive = sweepP > 0 && sweepP < 1;

      const dispersal = clamp01((t - T.disperse) / (T.done - T.disperse));

      ctx!.globalCompositeOperation = 'lighter';

      for (const p of particles) {
        const appear = clamp01((t - T.particlesIn - p.delay) / 520);
        if (appear <= 0) continue;

        // Convergence. The per-particle delay is reused here so the pixels that
        // faded in first also arrive first — the shape appears to knit itself.
        const cProg = clamp01((t - T.converge - p.delay * 0.7) / (T.formed - T.converge));
        const e = easeInOutCubic(cProg);

        // Pre-formation drift decays as the particle locks on, so there is no
        // visible snap between "floating" and "positioned".
        const drift = 1 - e;
        let x = lerp(p.sx, p.tx, e) + p.driftX * drift * Math.sin(t / 1600 + p.twinkle);
        let y = lerp(p.sy, p.ty, e) + p.driftY * drift * Math.cos(t / 1600 + p.twinkle);

        let alpha = appear * (0.55 + 0.45 * e);

        // Formed particles breathe very slightly — a perfectly static shape
        // looks like a pasted image rather than something being held together.
        if (cProg >= 1) {
          alpha *= 0.86 + 0.14 * Math.sin(t / 760 + p.twinkle);
        }

        if (dispersal > 0) {
          const d = easeOutExpo(dispersal);
          x += p.dx * d * 220;
          y += p.dy * d * 220;
          alpha *= 1 - dispersal;
        }

        let size = p.size * (0.6 + 0.4 * e);
        let sprite = p.green ? greenSprite : whiteSprite;

        // The sweep momentarily brightens and enlarges whatever it is passing
        // over, which is what sells it as light rather than a moving gradient.
        if (sweepLive) {
          const d = Math.abs(x - sweepX);
          const boost = Math.exp(-(d * d) / (2 * 90 * 90));
          if (boost > 0.02) {
            alpha = Math.min(1, alpha + boost * 0.9);
            size *= 1 + boost * 1.5;
            if (boost > 0.35) sprite = greenSprite;
          }
        }

        if (alpha <= 0.01) continue;
        ctx!.globalAlpha = Math.min(1, alpha);
        const s = size * 4;
        ctx!.drawImage(sprite, x - s / 2, y - s / 2, s, s);
      }

      ctx!.globalAlpha = 1;
      ctx!.globalCompositeOperation = 'source-over';

      if (t < T.done) raf = requestAnimationFrame(frame);
    }

    build();
    raf = requestAnimationFrame(frame);

    // Rebuilding on resize re-derives every target from the new viewport, so an
    // orientation change mid-animation doesn't leave the shape off-centre.
    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(build, 120);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', onResize);
    };
  }, [startedAt, symbolRef]);

  return <canvas ref={canvasRef} className="indep__canvas" aria-hidden="true" />;
}
