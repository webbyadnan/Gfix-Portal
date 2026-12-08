import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { X, ZoomIn, ZoomOut, Download, ExternalLink, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { GAvatar } from './GAvatar';
import './imageLightbox.css';

export interface LightboxImage {
  url: string;
  name?: string;
  uploadedBy?: {
    name: string;
    avatarUrl?: string | null;
  } | null;
}

interface ImageLightboxProps {
  images: LightboxImage[];
  /** Index to open at; null closes the viewer. */
  index: number | null;
  onClose: () => void;
  onIndexChange?: (i: number) => void;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEPS = [1, 1.5, 2, 3, 4];

function clamp(val: number, min: number, max: number) {
  return Math.min(max, Math.max(min, val));
}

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
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const [interacting, setInteracting] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const zoomRef = useRef(zoom);
  const offsetRef = useRef(offset);
  zoomRef.current = zoom;
  offsetRef.current = offset;

  // Multi-pointer state for reliable touch panning and two-finger pinch-to-zoom.
  const pointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const panState = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);
  const pinchState = useRef<{
    dist: number;
    zoom: number;
    origX: number;
    origY: number;
    midX: number;
    midY: number;
  } | null>(null);
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null);

  const open = index !== null && index >= 0 && index < images.length;
  const current = open ? images[index] : null;

  const clampOffset = useCallback((x: number, y: number, targetZoom: number) => {
    if (targetZoom <= MIN_ZOOM) return { x: 0, y: 0 };
    const stage = stageRef.current;
    const img = imgRef.current;
    if (!stage || !img) return { x, y };

    const stageW = stage.clientWidth;
    const stageH = stage.clientHeight;
    const scaledW = img.offsetWidth * targetZoom;
    const scaledH = img.offsetHeight * targetZoom;

    // Allow free movement across the full zoomed image (plus slight breathing room)
    // while keeping enough of the image in view so it cannot be lost off-screen.
    const maxX = Math.min(
      Math.max(0, (scaledW + stageW) / 2 - 48),
      Math.max(stageW * 0.25, (scaledW - stageW) / 2 + 32),
    );
    const maxY = Math.min(
      Math.max(0, (scaledH + stageH) / 2 - 48),
      Math.max(stageH * 0.25, (scaledH - stageH) / 2 + 32),
    );

    return {
      x: clamp(x, -maxX, maxX),
      y: clamp(y, -maxY, maxY),
    };
  }, []);

  const applyZoom = useCallback((nextZoomRaw: number, nextOffsetRaw?: { x: number; y: number }) => {
    const prevZoom = zoomRef.current;
    const nextZoom = nextZoomRaw <= 1.02 ? MIN_ZOOM : clamp(nextZoomRaw, MIN_ZOOM, MAX_ZOOM);

    if (nextZoom === MIN_ZOOM) {
      zoomRef.current = MIN_ZOOM;
      offsetRef.current = { x: 0, y: 0 };
      setZoom(MIN_ZOOM);
      setOffset({ x: 0, y: 0 });
      return;
    }

    const baseOffset = nextOffsetRaw ?? {
      x: offsetRef.current.x * (nextZoom / prevZoom),
      y: offsetRef.current.y * (nextZoom / prevZoom),
    };
    const clamped = clampOffset(baseOffset.x, baseOffset.y, nextZoom);
    zoomRef.current = nextZoom;
    offsetRef.current = clamped;
    setZoom(nextZoom);
    setOffset(clamped);
  }, [clampOffset]);

  const stepZoomIn = useCallback(() => {
    const next = ZOOM_STEPS.find((s) => s > zoomRef.current + 0.05) ?? MAX_ZOOM;
    applyZoom(next);
  }, [applyZoom]);

  const stepZoomOut = useCallback(() => {
    const next = [...ZOOM_STEPS].reverse().find((s) => s < zoomRef.current - 0.05) ?? MIN_ZOOM;
    applyZoom(next);
  }, [applyZoom]);

  const resetZoom = useCallback(() => {
    applyZoom(MIN_ZOOM, { x: 0, y: 0 });
  }, [applyZoom]);

  // Reset zoom and pan whenever the image changes — carrying a 3x zoom onto the
  // next picture leaves the viewer looking at an arbitrary corner of it.
  useEffect(() => {
    pointers.current.clear();
    panState.current = null;
    pinchState.current = null;
    setInteracting(false);
    setZoom(MIN_ZOOM);
    setOffset({ x: 0, y: 0 });
  }, [index, current?.url]);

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
      if (e.key === '+' || e.key === '=') stepZoomIn();
      if (e.key === '-') stepZoomOut();
      if (e.key === '0') resetZoom();
    };
    document.addEventListener('keydown', onKey);
    // The page behind must not scroll while the viewer owns the screen.
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose, go, stepZoomIn, stepZoomOut, resetZoom]);

  // Non-passive wheel listener so trackpad/mouse wheel zooms smoothly without scrolling.
  useEffect(() => {
    const stage = stageRef.current;
    if (!open || !stage) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * 0.0025);
      const nextZoom = clamp(zoomRef.current * factor, MIN_ZOOM, MAX_ZOOM);
      if (nextZoom <= 1.02) {
        applyZoom(MIN_ZOOM, { x: 0, y: 0 });
        return;
      }
      const rect = stage.getBoundingClientRect();
      const mx = e.clientX - (rect.left + rect.width / 2);
      const my = e.clientY - (rect.top + rect.height / 2);
      const ratio = nextZoom / zoomRef.current;
      applyZoom(nextZoom, {
        x: mx - (mx - offsetRef.current.x) * ratio,
        y: my - (my - offsetRef.current.y) * ratio,
      });
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, [open, applyZoom]);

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

  const beginPinchFromCurrentPointers = () => {
    const pts = Array.from(pointers.current.values());
    if (pts.length !== 2) return;
    const [a, b] = pts;
    const dist = Math.max(10, Math.hypot(b.x - a.x, b.y - a.y));
    pinchState.current = {
      dist,
      zoom: zoomRef.current,
      origX: offsetRef.current.x,
      origY: offsetRef.current.y,
      midX: (a.x + b.x) / 2,
      midY: (a.y + b.y) / 2,
    };
    panState.current = null;
    setInteracting(true);
  };

  const onStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Capture the pointer on the stage so fast finger drags or movements beyond
    // the image bounds never drop pointermove / pointerup events on mobile PWA.
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer is no longer active.
    }

    if (pointers.current.size === 2) {
      beginPinchFromCurrentPointers();
      return;
    }

    if (pointers.current.size === 1) {
      panState.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origX: offsetRef.current.x,
        origY: offsetRef.current.y,
        moved: false,
      };
      if (zoomRef.current > MIN_ZOOM) {
        setInteracting(true);
      }
    }
  };

  const onStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.current.size === 2 && pinchState.current) {
      const pts = Array.from(pointers.current.values());
      const [a, b] = pts;
      const dist = Math.max(10, Math.hypot(b.x - a.x, b.y - a.y));
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;

      const stage = stageRef.current;
      const rect = stage?.getBoundingClientRect();
      const centerX = rect ? rect.left + rect.width / 2 : 0;
      const centerY = rect ? rect.top + rect.height / 2 : 0;

      const start = pinchState.current;
      const nextZoom = clamp(start.zoom * (dist / start.dist), MIN_ZOOM, MAX_ZOOM);

      if (nextZoom <= 1.02) {
        zoomRef.current = MIN_ZOOM;
        offsetRef.current = { x: 0, y: 0 };
        setZoom(MIN_ZOOM);
        setOffset({ x: 0, y: 0 });
        return;
      }

      const ratio = nextZoom / start.zoom;
      const m0x = start.midX - centerX;
      const m0y = start.midY - centerY;
      const mx = midX - centerX;
      const my = midY - centerY;

      const rawX = mx - (m0x - start.origX) * ratio;
      const rawY = my - (m0y - start.origY) * ratio;
      const clamped = clampOffset(rawX, rawY, nextZoom);

      zoomRef.current = nextZoom;
      offsetRef.current = clamped;
      setZoom(nextZoom);
      setOffset(clamped);
      return;
    }

    if (pointers.current.size === 1 && panState.current && panState.current.pointerId === e.pointerId) {
      const dx = e.clientX - panState.current.startX;
      const dy = e.clientY - panState.current.startY;
      if (Math.hypot(dx, dy) > 4) {
        panState.current.moved = true;
      }
      if (zoomRef.current <= MIN_ZOOM) return;

      const next = clampOffset(panState.current.origX + dx, panState.current.origY + dy, zoomRef.current);
      offsetRef.current = next;
      setOffset(next);
    }
  };

  const toggleZoomAtPoint = (clientX: number, clientY: number) => {
    if (zoomRef.current > MIN_ZOOM) {
      applyZoom(MIN_ZOOM, { x: 0, y: 0 });
      return;
    }
    const stage = stageRef.current;
    const rect = stage?.getBoundingClientRect();
    const targetZoom = 2;
    if (!rect) {
      applyZoom(targetZoom);
      return;
    }
    const mx = clientX - (rect.left + rect.width / 2);
    const my = clientY - (rect.top + rect.height / 2);
    applyZoom(targetZoom, { x: -mx, y: -my });
  };

  const endStagePointer = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const wasTap = !cancelled
      && pointers.current.size === 1
      && panState.current?.pointerId === e.pointerId
      && !panState.current.moved;

    pointers.current.delete(e.pointerId);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore if capture was already released.
    }

    if (pointers.current.size === 1) {
      // Seamless handoff from 2-finger pinch to 1-finger pan without jumping.
      const [remainingId, pos] = Array.from(pointers.current.entries())[0];
      pinchState.current = null;
      panState.current = {
        pointerId: remainingId,
        startX: pos.x,
        startY: pos.y,
        origX: offsetRef.current.x,
        origY: offsetRef.current.y,
        moved: true,
      };
      setInteracting(zoomRef.current > MIN_ZOOM);
      return;
    }

    if (pointers.current.size === 0) {
      pinchState.current = null;
      panState.current = null;
      setInteracting(false);
    }

    // Touch double-tap to zoom in/out (desktop uses onDoubleClick).
    if (wasTap && e.pointerType === 'touch') {
      const now = Date.now();
      const prev = lastTap.current;
      if (prev && now - prev.time < 280 && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 28) {
        lastTap.current = null;
        toggleZoomAtPoint(e.clientX, e.clientY);
      } else {
        lastTap.current = { time: now, x: e.clientX, y: e.clientY };
      }
    }
  };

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

  const zoomed = zoom > MIN_ZOOM;

  return createPortal(
    <AnimatePresence>
      {open && current && (
        <motion.div
          className="glb"
          variants={backdrop as any}
          initial="hidden" animate="visible" exit="exit"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label={`Preview of ${fileNameFrom(current)}`}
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
                {zoomed && (
                  <button
                    className="glb__zoom-pill"
                    onClick={resetZoom}
                    title="Reset zoom"
                    aria-label="Reset zoom"
                  >
                    <RotateCcw size={12} />
                    <span>{zoom.toFixed(1).replace(/\.0$/, '')}x</span>
                  </button>
                )}
                <button
                  className="glb__btn"
                  onClick={stepZoomOut}
                  disabled={zoom <= MIN_ZOOM}
                  aria-label="Zoom out"
                ><ZoomOut size={17} /></button>
                <button
                  className="glb__btn"
                  onClick={stepZoomIn}
                  disabled={zoom >= MAX_ZOOM}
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
            <div
              ref={stageRef}
              className={`glb__stage${zoomed ? ' glb__stage--zoomed' : ''}${interacting ? ' glb__stage--interacting' : ''}`}
              onPointerDown={onStagePointerDown}
              onPointerMove={onStagePointerMove}
              onPointerUp={(e) => endStagePointer(e, false)}
              onPointerCancel={(e) => endStagePointer(e, true)}
              onDoubleClick={(e) => {
                if ((e.target as HTMLElement).closest('button')) return;
                toggleZoomAtPoint(e.clientX, e.clientY);
              }}
            >
              {images.length > 1 && !zoomed && (
                <button className="glb__nav glb__nav--prev" onClick={() => go(-1)} aria-label="Previous">
                  <ChevronLeft size={22} />
                </button>
              )}

              <img
                ref={imgRef}
                key={current.url}
                src={current.url}
                alt={fileNameFrom(current)}
                className={`glb__img${zoomed ? ' glb__img--zoomed' : ''}${interacting ? ' glb__img--panning' : ''}`}
                style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${zoom})` }}
                draggable={false}
              />

              {images.length > 1 && !zoomed && (
                <button className="glb__nav glb__nav--next" onClick={() => go(1)} aria-label="Next">
                  <ChevronRight size={22} />
                </button>
              )}
            </div>

            {/* Uploader credit (task attachments) */}
            {current.uploadedBy && (
              <div className="glb__footer">
                <div className="glb__uploader">
                  <GAvatar src={current.uploadedBy.avatarUrl} name={current.uploadedBy.name} size="xs" />
                  <span>Uploaded by <strong>{current.uploadedBy.name}</strong></span>
                </div>
              </div>
            )}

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
