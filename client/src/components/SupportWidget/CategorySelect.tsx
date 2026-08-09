import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion as m } from 'framer-motion';
import {
  AlertCircle,
  CalendarCheck,
  Check,
  ChevronDown,
  HelpCircle,
  ListChecks,
  MonitorSmartphone,
  Star,
} from 'lucide-react';
import { SUPPORT_CATEGORIES, type SupportCategory } from '../../api/support';
import { DUR, EASE_OUT } from '../../lib/motion';

/** An icon per category so the closed trigger is scannable, not just text. */
const ICONS: Record<SupportCategory, React.ElementType> = {
  PORTAL_ISSUE: MonitorSmartphone,
  TASK: ListChecks,
  ATTENDANCE: CalendarCheck,
  PERFORMANCE: Star,
  GENERAL: HelpCircle,
  OTHER: AlertCircle,
};

/**
 * Category picker replacing the native <select>.
 *
 * Native selects cannot be styled on iOS at all, so the dropdown was the one
 * control in the widget that ignored the theme entirely. This is a listbox
 * with real keyboard support rather than a div that merely looks like one.
 */
export default function CategorySelect({
  value,
  onChange,
  id,
}: {
  value: SupportCategory;
  onChange: (v: SupportCategory) => void;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = SUPPORT_CATEGORIES.find((c) => c.value === value) ?? SUPPORT_CATEGORIES[0];
  const SelectedIcon = ICONS[selected.value];

  // Close on outside click and on Escape — both expected of a popover, and
  // without them the menu can be left open behind the rest of the form.
  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="sw-combo" ref={rootRef}>
      <button
        id={id}
        type="button"
        className="sw-combo-trigger"
        data-open={open}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="sw-combo-icon"><SelectedIcon size={15} /></span>
        <span style={{ flex: 1 }}>{selected.label}</span>
        <m.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: DUR.med, ease: EASE_OUT }}
          style={{ display: 'inline-flex', color: 'var(--text-tertiary)' }}
        >
          <ChevronDown size={16} />
        </m.span>
      </button>

      <AnimatePresence>
        {open && (
          <m.div
            className="sw-combo-menu"
            role="listbox"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: DUR.fast, ease: EASE_OUT }}
          >
            {SUPPORT_CATEGORIES.map((c, i) => {
              const Icon = ICONS[c.value];
              const active = c.value === value;
              return (
                <m.button
                  key={c.value}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className="sw-combo-option"
                  data-active={active}
                  onClick={() => {
                    onChange(c.value);
                    setOpen(false);
                  }}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: DUR.fast, ease: EASE_OUT, delay: i * 0.02 }}
                >
                  <Icon size={15} style={{ flexShrink: 0 }} />
                  <span style={{ flex: 1 }}>{c.label}</span>
                  {active && <Check size={14} />}
                </m.button>
              );
            })}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}
