import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { X, ZoomIn, ZoomOut, Download, ExternalLink, ChevronLeft, ChevronRight } from 'lucide-react';
import './imageLightbox.css';

export interface LightboxImage {
  url: string;
  name?: string;
}

interface ImageLightboxProps {
  images: LightboxImage[];
  /** Index to open at; null closes the viewer. */
  index: number | null;
  onClose: () => void;
  onIndexChange?: (i: number) => void;
}

const ZOOM_STEPS = [1, 1.5, 2, 3];

/**
 * Short confirmation tone on download.
 *
 * Synthesised rather than shipped as an audio file: it avoids a binary asset
 * and a network fetch that could land after the click. The AudioContext is
 * created lazily because browsers block one built before a user gesture.
 */
function playBeep() {
  try {
    const Ctx = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);

    // Quick attack, short exponential decay — a hard stop on a sine produces
    // an audible click.
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.16);

    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
    osc.onended = () => ctx.close().catch(() => {});
  } catch {
    // Audio is a nicety — never let it break the download.
  }
}

function fileNameFrom(img: LightboxImage): string {
  if (img.name) return img.name;
  try {
    const path = new URL(img.url, window.location.origin).pathname;
    return decodeURIComponent(path.split('/').pop() || 'image');
  } catch {
    return 'image';
  }
}

export function ImageLightbox({ images, index, onClose, onIndexChange }: ImageLightboxProps) {
  const reduced = useReducedMotion();
  const [zoomStep, setZoomStep] = useState(0);
  const [panning, setPanning] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragStart = useRef<{ x: number; y: number } | null>(null);

  const open = index !== null && index >= 0 && index < images.length;
  const current = open ? images[index] : null;
  const zoom = ZOOM_STEPS[zoomStep];

  // Reset zoom and pan whenever the image changes — carrying a 3x zoom onto the
  // next picture leaves the viewer looking at an arbitrary corner of it.
  useEffect(() => { setZoomStep(0); setOffset({ x: 0, y: 0 }); }, [index]);

  const go = useCallback((delta: number) => {
    if (index === null || images.length < 2) return;
    const next = (index + delta + images.length) % images.length;
    onIndexChange?.(next);
  }, [index, images.length, onIndexChange]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === '+' || e.key === '=') setZoomStep((z) => Math.min(z + 1, ZOOM_STEPS.length - 1));
      if (e.key === '-') setZoomStep((z) => Math.max(z - 1, 0));
    };
    document.addEventListener('keydown', onKey);
    // The page behind must not scroll while the viewer owns the screen.
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose, go]);

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!current) return;
    playBeep();

    // Fetch-then-blob so the file actually saves. A plain `download` attribute
    // is ignored cross-origin, which is exactly where these images live —
    // the browser would navigate to the image instead of saving it.
    try {
      const res = await fetch(current.url, { mode: 'cors' });
      if (!res.ok) throw new Error('fetch failed');
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = fileNameFrom(current);
      a.click();
      URL.revokeObjectURL(objUrl);
    } catch {
      // CORS blocked it — fall back to opening in a new tab so the user can
      // still save it manually.
      window.open(current.url, '_blank', 'noopener,noreferrer');
    }
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (zoom === 1) return;
    setPanning(true);
    dragStart.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!panning || !dragStart.current) return;
    setOffset({ x: e.clientX - dragStart.current.x, y: e.clientY - dragStart.current.y });
  };
  const endPan = () => { setPanning(false); dragStart.current = null; };

  const backdrop = reduced
    ? { hidden: { opacity: 1 }, visible: { opacity: 1 }, exit: { opacity: 1 } }
    : { hidden: { opacity: 0 }, visible: { opacity: 1 }, exit: { opacity: 0 } };

  const panel = reduced
    ? { hidden: { opacity: 1 }, visible: { opacity: 1 }, exit: { opacity: 1 } }
    : {
        hidden:  { opacity: 0, scale: 0.94, y: 12 },
        visible: { opacity: 1, scale: 1, y: 0, transition: { type: 'spring', stiffness: 280, damping: 26 } },
        exit:    { opacity: 0, scale: 0.97, y: 6, transition: { duration: 0.14 } },
      };

  return createPortal(
    <AnimatePresence>
      {open && current && (
        <motion.div
          className="glb"
          variants={backdrop as any}
          initial="hidden" animate="visible" exit="exit"
          onClick={onClose}
        >
          <motion.div
            className="glb__panel"
            variants={panel as any}
            initial="hidden" animate="visible" exit="exit"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="glb__bar">
              <span className="glb__name" title={fileNameFrom(current)}>{fileNameFrom(current)}</span>
              <div className="glb__actions">
                <button
                  className="glb__btn"
                  onClick={() => setZoomStep((z) => Math.max(z - 1, 0))}
                  disabled={zoomStep === 0}
                  aria-label="Zoom out"
                ><ZoomOut size={17} /></button>
                <button
                  className="glb__btn"
                  onClick={() => setZoomStep((z) => Math.min(z + 1, ZOOM_STEPS.length - 1))}
                  disabled={zoomStep === ZOOM_STEPS.length - 1}
                  aria-label="Zoom in"
                ><ZoomIn size={17} /></button>
                <button
                  className="glb__btn"
                  onClick={() => window.open(current.url, '_blank', 'noopener,noreferrer')}
                  aria-label="Open in new tab"
                ><ExternalLink size={17} /></button>
                <button className="glb__btn" onClick={handleDownload} aria-label="Download">
                  <Download size={17} />
                </button>
                <button className="glb__btn glb__btn--close" onClick={onClose} aria-label="Close">
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Stage */}
            <div className="glb__stage">
              {images.length > 1 && (
                <button className="glb__nav glb__nav--prev" onClick={() => go(-1)} aria-label="Previous">
                  <ChevronLeft size={22} />
                </button>
              )}

              <img
                key={current.url}
                src={current.url}
                alt={fileNameFrom(current)}
                className={`glb__img${zoom > 1 ? ' glb__img--zoomed' : ''}${panning ? ' glb__img--panning' : ''}`}
                style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={endPan}
                onPointerLeave={endPan}
                draggable={false}
              />

              {images.length > 1 && (
                <button className="glb__nav glb__nav--next" onClick={() => go(1)} aria-label="Next">
                  <ChevronRight size={22} />
                </button>
              )}
            </div>

            {/* Thumbnail strip — only earns its space with more than one image. */}
            {images.length > 1 && (
              <div className="glb__strip">
                {images.map((img, i) => (
                  <button
                    key={img.url + i}
                    className={`glb__thumb${i === index ? ' glb__thumb--active' : ''}`}
                    onClick={() => onIndexChange?.(i)}
                    aria-label={`Image ${i + 1}`}
                  >
                    <img src={img.url} alt="" draggable={false} />
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
