import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, Search, UserX } from 'lucide-react';
import { GAvatar } from '../ui/GAvatar';
import { useMotion, scaleIn } from '../../lib/motion';
import './assigneePicker.css';

export interface AssigneeOption {
  id: string;
  name: string;
  role?: string;
  avatarUrl?: string | null;
  department?: { name: string } | null;
}

interface AssigneePickerProps {
  value: string;                 // user id, or 'none'
  options: AssigneeOption[];
  onChange: (id: string) => void;
  disabled?: boolean;
  /** Label for the unassigned entry. */
  emptyLabel?: string;
}

const UNASSIGNED = 'none';

/**
 * Replaces the native <select> for assignees. A native select can't show an
 * avatar per row, and on a long team the flat list is hard to scan — this adds
 * faces, roles and a filter, and stays keyboard-navigable.
 */
export function AssigneePicker({
  value,
  options,
  onChange,
  disabled = false,
  emptyLabel = 'Unassigned',
}: AssigneePickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const { variants, transition } = useMotion(scaleIn);

  const selected = options.find((o) => o.id === value) ?? null;

  // The unassigned entry is part of the list so arrow keys reach it.
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = q
      ? options.filter(
          (o) =>
            o.name.toLowerCase().includes(q) ||
            (o.role ?? '').toLowerCase().includes(q) ||
            (o.department?.name ?? '').toLowerCase().includes(q),
        )
      : options;
    return [{ id: UNASSIGNED, name: emptyLabel } as AssigneeOption, ...matches];
  }, [options, query, emptyLabel]);

  // Reopening should start on the current selection, not wherever we left off.
  useEffect(() => {
    if (!open) return;
    const i = filtered.findIndex((o) => o.id === value);
    setActiveIndex(i >= 0 ? i : 0);
    const raf = requestAnimationFrame(() => searchRef.current?.focus());
    return () => cancelAnimationFrame(raf);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Filtering can shrink the list out from under the cursor.
  useEffect(() => {
    setActiveIndex((i) => Math.min(i, Math.max(0, filtered.length - 1)));
  }, [filtered.length]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>('[data-active="true"]')
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const commit = (id: string) => {
    onChange(id);
    setOpen(false);
    setQuery('');
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActiveIndex((i) => (i + 1) % filtered.length);
        break;
      case 'ArrowUp':
        e.preventDefault();
        setActiveIndex((i) => (i - 1 + filtered.length) % filtered.length);
        break;
      case 'Home':
        e.preventDefault();
        setActiveIndex(0);
        break;
      case 'End':
        e.preventDefault();
        setActiveIndex(filtered.length - 1);
        break;
      case 'Enter': {
        e.preventDefault();
        const option = filtered[activeIndex];
        if (option) commit(option.id);
        break;
      }
      case 'Escape':
        e.preventDefault();
        setOpen(false);
        setQuery('');
        break;
    }
  };

  return (
    <div className="gap-picker" ref={rootRef} onKeyDown={onKeyDown}>
      <button
        type="button"
        className="gap-picker__trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
      >
        {selected ? (
          <>
            <GAvatar size="sm" name={selected.name} src={selected.avatarUrl} />
            <span className="gap-picker__name">{selected.name}</span>
            {selected.role && <span className="gap-picker__meta">{selected.role}</span>}
          </>
        ) : (
          <>
            <span className="gap-picker__empty-icon">
              <UserX size={13} />
            </span>
            <span className="gap-picker__name gap-picker__name--empty">{emptyLabel}</span>
          </>
        )}
        <ChevronDown size={15} className={`gap-picker__chevron ${open ? 'is-open' : ''}`} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            className="gap-picker__panel"
            role="listbox"
            variants={variants}
            initial="hidden"
            animate="visible"
            exit="hidden"
            transition={transition}
          >
            <div className="gap-picker__search">
              <Search size={14} />
              <input
                ref={searchRef}
                value={query}
                placeholder="Search people…"
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <div className="gap-picker__list" ref={listRef}>
              {filtered.map((option, i) => {
                const isUnassigned = option.id === UNASSIGNED;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="option"
                    aria-selected={option.id === value}
                    data-active={i === activeIndex}
                    className="gap-picker__option"
                    onMouseEnter={() => setActiveIndex(i)}
                    onClick={() => commit(option.id)}
                  >
                    {isUnassigned ? (
                      <span className="gap-picker__empty-icon">
                        <UserX size={13} />
                      </span>
                    ) : (
                      <GAvatar size="sm" name={option.name} src={option.avatarUrl} />
                    )}

                    <span className="gap-picker__option-text">
                      <span className="gap-picker__option-name">{option.name}</span>
                      {!isUnassigned && (option.role || option.department) && (
                        <span className="gap-picker__option-meta">
                          {[option.role, option.department?.name].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </span>

                    {option.id === value && <Check size={15} className="gap-picker__check" />}
                  </button>
                );
              })}

              {filtered.length === 1 && query.trim() && (
                <p className="gap-picker__no-results">No one matches “{query.trim()}”.</p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
