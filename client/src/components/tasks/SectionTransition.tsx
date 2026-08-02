import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

interface SectionTransitionProps {
  /** Current section — changing this triggers the swap. */
  sectionKey: string;
  /** Section keys in the order they appear in the tab strip. */
  order: readonly string[];
  children: ReactNode;
  className?: string;
}

// dir === 0 means reduced motion: cross-fade only, no travel.
const slide = (dir: number) => (dir === 0 ? 0 : dir > 0 ? 42 : -42);

const variants: any = {
  hidden: (dir: number) => ({ opacity: 0, x: slide(dir), scale: dir === 0 ? 1 : 0.985 }),
  visible: {
    opacity: 1,
    x: 0,
    scale: 1,
    transition: { type: 'spring', stiffness: 260, damping: 26, staggerChildren: 0.035, delayChildren: 0.04 },
  },
  exit: (dir: number) => ({
    opacity: 0,
    x: -slide(dir),
    scale: dir === 0 ? 1 : 0.985,
    // Leaving is quicker than arriving — a slow exit feels like lag.
    transition: { duration: 0.15, ease: [0.4, 0, 1, 1] },
  }),
};

/**
 * Slides task sections in the direction the eye just travelled: the outgoing
 * section leaves toward the tab you came from, the new one enters from the side
 * of the tab you picked. Without the direction both swaps look identical and
 * the movement reads as decoration.
 *
 * Shared because four task pages need it and hand-rolling it per page is how
 * they drift apart.
 */
export function SectionTransition({ sectionKey, order, children, className }: SectionTransitionProps) {
  const reducedMotion = useReducedMotion();

  // Deriving direction during render (the sanctioned "adjust state on prop
  // change" pattern) keeps it in the same commit as the key change — an effect
  // would land a frame late and the first swap would slide the wrong way.
  const [prevKey, setPrevKey] = useState(sectionKey);
  const [direction, setDirection] = useState(0);

  if (prevKey !== sectionKey) {
    const from = order.indexOf(prevKey);
    const to = order.indexOf(sectionKey);
    // Unknown keys fall back to a forward slide rather than a jump.
    setDirection(from === -1 || to === -1 ? 1 : to > from ? 1 : -1);
    setPrevKey(sectionKey);
  }

  const dir = reducedMotion ? 0 : direction;

  return (
    // mode="wait" — overlapping two long lists cross-fades into mush.
    // initial={false} keeps the first paint from sliding in.
    <AnimatePresence mode="wait" custom={dir} initial={false}>
      <motion.div
        key={sectionKey}
        custom={dir}
        variants={variants}
        initial="hidden"
        animate="visible"
        exit="exit"
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
