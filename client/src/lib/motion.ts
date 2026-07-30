import { useReducedMotion } from 'framer-motion';
import type { Transition, Variants } from 'framer-motion';

/**
 * Shared motion language for framer-motion.
 *
 * These mirror the CSS custom properties in index.css (--ease-out, --dur-*) on
 * purpose. When JS-driven and CSS-driven motion use different curves the UI
 * feels subtly incoherent, and that mismatch is one of the clearest "this was
 * assembled, not designed" tells.
 *
 * IMPORTANT: the global `@media (prefers-reduced-motion: reduce)` block in
 * index.css only neutralises CSS animations and transitions. Framer Motion
 * drives transforms from JS, so it sails straight through that block — the
 * `useMotion()` hook below is what actually honours the preference.
 */

/** cubic-bezier(0.16, 1, 0.3, 1) — matches --ease-out. */
export const EASE_OUT = [0.16, 1, 0.3, 1] as const;

/** Seconds, mirroring --dur-fast / --dur-med / --dur-slow. */
export const DUR = {
  fast: 0.12,
  med: 0.18,
  slow: 0.26,
} as const;

export const transition: Transition = {
  duration: DUR.med,
  ease: EASE_OUT,
};

/** Fade up — the default for content entering a page or list. */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition },
};

/** Scale in — for popovers, dialogs, and anything with an origin point. */
export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.96 },
  visible: { opacity: 1, scale: 1, transition },
};

/** Plain fade — for overlays and backdrops. */
export const fade: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: DUR.fast, ease: EASE_OUT } },
};

/**
 * Stagger children of a list. Capped deliberately: a long stagger on a big list
 * makes the last item arrive late enough to feel like lag rather than polish.
 */
export function stagger(each = 0.03, max = 0.25): Variants {
  return {
    hidden: {},
    visible: {
      transition: { staggerChildren: each, delayChildren: 0, staggerDirection: 1, when: 'beforeChildren', duration: max },
    },
  };
}

/**
 * Returns motion config that collapses to an instant state change when the user
 * has asked for reduced motion. Prefer this over importing the variants
 * directly, so the preference is respected everywhere by default.
 *
 * ```tsx
 * const { variants, transition, reduced } = useMotion(fadeUp);
 * <m.div variants={variants} initial="hidden" animate="visible" />
 * ```
 */
export function useMotion(variants: Variants = fadeUp) {
  const reduced = useReducedMotion();

  if (reduced) {
    return {
      reduced: true as const,
      // Same state names, no movement — components don't need to branch.
      variants: {
        hidden: { opacity: 1 },
        visible: { opacity: 1, transition: { duration: 0 } },
      } satisfies Variants,
      transition: { duration: 0 } satisfies Transition,
    };
  }

  return { reduced: false as const, variants, transition };
}
