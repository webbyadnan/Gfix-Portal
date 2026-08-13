import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { EASE_OUT } from '../../lib/motion';
import IndependenceCanvas from './IndependenceCanvas';
import {
  ANNIVERSARY,
  EVENT_YEAR,
  FOUNDING_YEAR,
  SWEEP_MS,
  T,
  markIntroShown,
  shouldPlayIntro,
} from './independence-utils';
import './independence.css';

/** Timeline constants are authored in ms; framer-motion wants seconds. */
const s = (ms: number): number => ms / 1000;

const TITLE_WORDS = ['YEARS', 'OF', 'PAKISTAN'] as const;

/**
 * Cinematic Independence Day opening, layered over the live portal.
 *
 * Mounted once by AppLayout, which is the single shell every authenticated
 * role renders inside — so CEO, MD, Leader, Co-Leader, Team, OM, Sub-OM and
 * Support Agent all get it from one mount point, and the login screen (which
 * renders outside the shell) correctly does not.
 *
 * The overlay is `pointer-events: none` throughout. It is decorative and
 * short, so it must never intercept a click meant for the app underneath —
 * that is also why there is no dismiss button, only Escape.
 */
export default function IndependenceIntro() {
  // Decided once per mount. Reading in the initialiser (rather than an effect)
  // means the first painted frame is already correct — no flash of the intro
  // for users who have seen it this session.
  const [active] = useState(shouldPlayIntro);
  const [open, setOpen] = useState(true);
  const reduced = useReducedMotion();
  const startedAt = useRef(0);
  // Measured by the canvas so the crescent is drawn into exactly the room the
  // typography left for it, at any viewport size.
  const symbolRef = useRef<HTMLDivElement>(null);
  if (active && startedAt.current === 0) startedAt.current = performance.now();

  // Reduced motion gets the same message on a much shorter, movement-free
  // timeline: the content still communicates the occasion, it just doesn't
  // travel to get there. Still generous enough to read every line — the point
  // is removing motion, not rushing the reader.
  const closeAt = reduced ? 5200 : T.overlayOut;

  const finish = useCallback(() => {
    markIntroShown();
  }, []);

  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => setOpen(false), closeAt);

    // Escape is the only interaction: a full-screen takeover the user cannot
    // dismiss is hostile, however brief.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [active, closeAt]);

  if (!active) return null;

  const fadeUpBlur = (delayMs: number, y = 20) =>
    reduced
      ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.5 } }
      : {
          initial: { opacity: 0, y, scale: 0.95, filter: 'blur(10px)' },
          animate: { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' },
          transition: { duration: 0.95, delay: s(delayMs), ease: EASE_OUT },
        };

  return (
    <AnimatePresence onExitComplete={finish}>
      {open && (
        <motion.div
          className="indep"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{
            // Exit spans overlayOut → done, so the dissolve back to the portal
            // is unhurried rather than a cut.
            duration: reduced ? 0.4 : s(T.done - T.overlayOut),
            ease: EASE_OUT,
          }}
        >
          {/* Atmosphere: darkens the portal and washes in a low green aura.
              Deliberately not a flat green fill — the flag colour is dark
              enough that filling the screen with it reads as a broken theme. */}
          <div className="indep__backdrop" aria-hidden="true" />
          <motion.div
            className="indep__aura"
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: reduced ? 0.5 : [0, 0.5, 0.85, 0.7, 0.6], scale: 1 }}
            transition={{ duration: reduced ? 0.4 : 8, ease: 'easeOut' }}
          />

          {!reduced && <IndependenceCanvas startedAt={startedAt.current} symbolRef={symbolRef} />}

          {/* The visible streak. The canvas separately brightens particles as
              this passes over them, so the light appears to interact with the
              crescent rather than slide behind it. */}
          {!reduced && (
            <motion.div
              className="indep__sweep"
              aria-hidden="true"
              initial={{ x: '-30vw', opacity: 0 }}
              animate={{ x: '130vw', opacity: [0, 1, 1, 0] }}
              transition={{ duration: s(SWEEP_MS), delay: s(T.sweep), ease: EASE_OUT }}
            />
          )}

          <div className="indep__content">
            {/* Absorbs whatever vertical room the typography does not use. The
                canvas measures this box and draws the crescent to fit it, so
                the two can never collide regardless of viewport height. */}
            {!reduced && <div ref={symbolRef} className="indep__symbol-space" aria-hidden="true" />}

            <motion.div className="indep__numeral" aria-hidden="true" {...fadeUpBlur(T.numeral)}>
              {ANNIVERSARY}
            </motion.div>

            <div className="indep__title" aria-hidden="true">
              {TITLE_WORDS.map((word, i) => (
                <motion.span
                  key={word}
                  className="indep__title-word"
                  {...(reduced
                    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.5 } }
                    : {
                        initial: { opacity: 0, y: 14, filter: 'blur(6px)' },
                        animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
                        transition: { duration: 0.8, delay: s(T.title) + i * 0.16, ease: EASE_OUT },
                      })}
                >
                  {word}
                </motion.span>
              ))}
            </div>

            <motion.div
              className="indep__date"
              aria-hidden="true"
              {...(reduced
                ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.5 } }
                : {
                    initial: { opacity: 0, letterSpacing: '0.8em' },
                    animate: { opacity: 0.72, letterSpacing: '0.3em' },
                    transition: { duration: 1.3, delay: s(T.date), ease: EASE_OUT },
                  })}
            >
              14 AUGUST {FOUNDING_YEAR} — {EVENT_YEAR}
            </motion.div>

            <motion.div
              className="indep__zindabad"
              {...(reduced
                ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.5 } }
                : {
                    initial: { opacity: 0, y: 12 },
                    animate: { opacity: 1, y: 0 },
                    transition: { duration: 1, delay: s(T.zindabad), ease: EASE_OUT },
                  })}
            >
              {/* The Urdu is the primary line: Noto Nastaliq Urdu is already
                  loaded for the app, so this costs nothing and reads as
                  genuinely Pakistani rather than a translated caption. */}
              <span className="indep__zindabad-ur" lang="ur" dir="rtl">
                پاکستان زندہ باد
              </span>
              <span className="indep__zindabad-en">PAKISTAN ZINDABAD</span>
            </motion.div>

            {/* Greeting + attribution. Last to arrive and the quietest thing on
                screen: a sign-off should settle under the message, not compete
                with it. */}
            <motion.div
              className="indep__credit"
              aria-hidden="true"
              {...(reduced
                ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.5 } }
                : {
                    initial: { opacity: 0, y: 8 },
                    animate: { opacity: 1, y: 0 },
                    transition: { duration: 1.1, delay: s(T.credit), ease: EASE_OUT },
                  })}
            >
              <span className="indep__credit-rule" />
              <span className="indep__credit-greet">Happy Independence Day</span>
              <span className="indep__credit-by">Adnan Khan &amp; the Technical Team</span>
            </motion.div>
          </div>

          {/* One announcement for assistive tech — everything above is
              decorative and hidden, so this is what actually gets read. */}
          <p className="indep__sr" role="status">
            {`Happy Independence Day. Celebrating ${ANNIVERSARY} years of Pakistan, 14 August ${FOUNDING_YEAR} to ${EVENT_YEAR}. Pakistan Zindabad. From Adnan Khan and the technical team.`}
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
