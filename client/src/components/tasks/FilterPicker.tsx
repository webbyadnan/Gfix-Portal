import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, Search, Users, type LucideIcon } from 'lucide-react';
import { GAvatar } from '../ui/GAvatar';
import { useMotion, scaleIn } from '../../lib/motion';
import './assigneePicker.css';

export interface FilterOption {
  id: string;
  name: string;
  role?: string;
  avatarUrl?: string | null;
  department?: { name: string } | null;
}

interface FilterPickerProps {
  value: string;
  options: FilterOption[];
  onChange: (id: string) => void;
  /** id standing for "everything" (filters) or "none" (assignee). */
  allValue: string;
  /** Label shown in the trigger + list when allValue is active. */
  allLabel: string;
  /** Icon for the "everything" entry. */
  allIcon?: LucideIcon;
  /** tinted = accent circle (filters); dashed = placeholder circle (assignee). */
  allVariant?: 'tinted' | 'dashed';
  /** Trigger fills its container (form grid) or hugs its content (toolbar). */
  fill?: boolean;
  disabled?: boolean;
  /** Dropdown menu alignment relative to trigger ('left', 'right', or 'auto' based on viewport position). */
  align?: 'left' | 'right' | 'auto';
  /** Show the search-as-you-type field. Toolbar filters drop it for a compact list. */
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Supports a {query} placeholder. */
  emptyMessage?: string;
}

/**
 * Replaces the native <select> for pickers and filters. A native select can't
 * show an avatar per row, and on a long team the flat list is hard to scan —
 * this adds faces, roles and a filter, and stays keyboard-navigable. A leading
 * "everything" entry (all members / all departments / unassigned) is always
 * available so the keyboard can reach it.
 */
export function FilterPicker({
  value,
  options,
  onChange,
  allValue,
  allLabel,
  allIcon: AllIcon = Users,
  allVariant = 'dashed',
  fill = false,
  disabled = false,
  align = 'auto',
  searchable = true,
  searchPlaceholder = 'Search…',
  emptyMessage,
}: FilterPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [placement, setPlacement] = useState<'left' | 'right'>('left');

  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const { variants, transition } = useMotion(scaleIn);

  const selected = options.find((o) => o.id === value) ?? null;

  // Calculate dynamic placement to avoid clipping off-screen on mobile or tight spaces.
  useEffect(() => {
    if (!open || !rootRef.current) return;
    if (align === 'left' || align === 'right') {
      setPlacement(align);
      return;
    }
    const rect = rootRef.current.getBoundingClientRect();
    const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
    const spaceOnRight = viewportWidth - rect.left;
    const spaceOnLeft = rect.right;
    if (spaceOnRight < 260 && spaceOnLeft > spaceOnRight) {
      setPlacement('right');
    } else {
      setPlacement('left');
    }
  }, [open, align]);

  // The "everything" entry is part of the list so arrow keys reach it.
  const filtered = useMemo(() => {
    if (!searchable) return [{ id: allValue, name: allLabel } as FilterOption, ...options];
    const q = query.trim().toLowerCase();
    const matches = q
      ? options.filter(
          (o) =>
            o.name.toLowerCase().includes(q) ||
            (o.role ?? '').toLowerCase().includes(q) ||
            (o.department?.name ?? '').toLowerCase().includes(q),
        )
      : options;
    return [{ id: allValue, name: allLabel } as FilterOption, ...matches];
  }, [options, query, searchable, allValue, allLabel]);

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

  const allClassName = allVariant === 'tinted' ? 'gap-picker__all-icon' : 'gap-picker__empty-icon';
  const allNameClassName = allVariant === 'tinted' ? 'gap-picker__name' : 'gap-picker__name gap-picker__name--empty';

  return (
    <div className={`gap-picker ${fill ? '' : 'gap-picker--auto'} ${open ? 'is-open' : ''}`} ref={rootRef} onKeyDown={onKeyDown}>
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
            <span className={allClassName}>
              <AllIcon size={13} />
            </span>
            <span className={allNameClassName}>{allLabel}</span>
          </>
        )}
        <ChevronDown size={15} className={`gap-picker__chevron ${open ? 'is-open' : ''}`} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            className={`gap-picker__panel gap-picker__panel--${placement}`}
            role="listbox"
            variants={variants}
            initial="hidden"
            animate="visible"
            exit="hidden"
            transition={transition}
          >
            {searchable && (
              <div className="gap-picker__search">
                <Search size={14} />
                <div className="fw"><input
                  ref={searchRef}
                  value={query}
                  placeholder={searchPlaceholder}
                  onChange={(e) => setQuery(e.target.value)}
                /></div>
              </div>
            )}

            <div className="gap-picker__list" ref={listRef}>
              {filtered.map((option, i) => {
                const isAll = option.id === allValue;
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
                    {isAll ? (
                      <span className={allClassName}>
                        <AllIcon size={13} />
                      </span>
                    ) : (
                      <GAvatar size="sm" name={option.name} src={option.avatarUrl} />
                    )}

                    <span className="gap-picker__option-text">
                      <span className="gap-picker__option-name">{option.name}</span>
                      {!isAll && (option.role || option.department) && (
                        <span className="gap-picker__option-meta">
                          {[option.role, option.department?.name].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </span>

                    {option.id === value && <Check size={15} className="gap-picker__check" />}
                  </button>
                );
              })}

              {searchable && filtered.length === 1 && query.trim() && (
                <p className="gap-picker__no-results">
                  {emptyMessage
                    ? emptyMessage.replace('{query}', query.trim())
                    : `No matches for “${query.trim()}”.`}
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
