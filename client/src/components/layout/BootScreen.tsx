import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { EASE_OUT, fadeUp, scaleIn, stagger, useMotion } from '../../lib/motion';
import './BootScreen.css';

// Same ImageKit mark the Sidebar and LoginPage use, so the splash and the app
// share one logo. The tile falls back to a styled "G" monogram if the images
// can't load (offline cold start, slow CDN).
const LOGO_DARK = 'https://ik.imagekit.io/vveiuli91/Pictures/Logo%202%20Black%20Theme.png';
const LOGO_LIGHT = 'https://ik.imagekit.io/vveiuli91/Pictures/Logo%202.png?updatedAt=1778654364670';

// Onboarding copy — a short, factual handshake with the boot stages the auth
// gate actually runs (token check → profile sync → socket connect → done).
const STATUS_STEPS = [
  'Securing your session',
  'Syncing your workspace',
  'Connecting live updates',
  'Welcome back',
];

export default function BootScreen() {
  const { reduced } = useMotion(fadeUp);
  const { variants: tileVariants } = useMotion(scaleIn);
  const { variants: staggerVariants } = useMotion(stagger(0.06, 0.2));
  const { variants: fadeUpVariants } = useMotion(fadeUp);

  const [logoBroken, setLogoBroken] = useState(false);
  const [statusIdx, setStatusIdx] = useState(0);

  // The static #boot-splash from index.html has done its job — hand over to
  // this screen without any visual jump. Idempotent under StrictMode.
  useEffect(() => {
    document.getElementById('boot-splash')?.remove();
  }, []);

  useEffect(() => {
    if (statusIdx >= STATUS_STEPS.length - 1) return;
    const t = window.setTimeout(() => setStatusIdx((i) => i + 1), 550);
    return () => window.clearTimeout(t);
  }, [statusIdx]);

  return (
    <motion.div
      className="boot-screen"
      role="status"
      aria-label="Loading GFix Portal"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: reduced ? 0 : 0.26, ease: EASE_OUT } }}
      exit={{ opacity: 0, y: reduced ? 0 : -6, transition: { duration: reduced ? 0 : 0.26, ease: EASE_OUT } }}
    >
      <div className="boot-screen__inner">
        <motion.div className="boot-screen__tile" variants={tileVariants} initial="hidden" animate="visible">
          {logoBroken ? (
            <span className="boot-screen__monogram">G</span>
          ) : (
            <>
              <img src={LOGO_DARK} alt="" className="boot-screen__logo boot-screen__logo--dark" onError={() => setLogoBroken(true)} />
              <img src={LOGO_LIGHT} alt="" className="boot-screen__logo boot-screen__logo--light" onError={() => setLogoBroken(true)} />
            </>
          )}
        </motion.div>

        <motion.div className="boot-screen__wordmark" variants={staggerVariants} initial="hidden" animate="visible">
          <motion.span variants={fadeUpVariants} className="boot-screen__word">GFIX</motion.span>
          <motion.span variants={fadeUpVariants} className="boot-screen__sub">PORTAL</motion.span>
        </motion.div>

        <motion.div className="boot-screen__track" variants={fadeUpVariants} initial="hidden" animate="visible">
          <motion.div
            className="boot-screen__fill"
            initial={{ width: 0 }}
            animate={{ width: '92%' }}
            transition={{ duration: reduced ? 0 : 1.6, ease: EASE_OUT, delay: reduced ? 0 : 0.15 }}
          />
        </motion.div>

        <div className="boot-screen__status" aria-live="polite">
          <AnimatePresence mode="wait">
            <motion.span
              key={statusIdx}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0, transition: { duration: reduced ? 0 : 0.2, ease: EASE_OUT } }}
              exit={{ opacity: 0, y: -6, transition: { duration: reduced ? 0 : 0.15, ease: EASE_OUT } }}
            >
              {STATUS_STEPS[statusIdx]}
            </motion.span>
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}
