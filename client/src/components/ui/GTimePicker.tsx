import { useEffect, useRef } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Clock, X } from 'lucide-react';
import './GTimePicker.css';
import { UISound } from '../../lib/animatedUi';

export interface GTimePickerProps {
  value: string; // "HH:mm" (24-hour) — stays compatible with the date+time combine
  onChange: (value: string) => void;
  disabled?: boolean;
  label?: string;
  id?: string;
  required?: boolean;
  placeholder?: string;
}

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1); // 1..12
const MINUTES = Array.from({ length: 60 }, (_, i) => i);    // 0..59

type Meridiem = 'AM' | 'PM';

function parse(v: string): { h: number; m: number; ap: Meridiem } {
  if (!v || !/^\d{1,2}:\d{2}$/.test(v)) return { h: 12, m: 0, ap: 'PM' };
  const [hs, ms] = v.split(':');
  const H = parseInt(hs, 10);
  const M = parseInt(ms, 10);
  return { h: H % 12 || 12, m: M, ap: H < 12 ? 'AM' : 'PM' };
}

function to24(h: number, m: number, ap: Meridiem): string {
  let H = h % 12;
  if (ap === 'PM') H += 12;
  return `${String(H).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function display(v: string): string {
  if (!v) return '';
  const { h, m, ap } = parse(v);
  return `${h}:${String(m).padStart(2, '0')} ${ap}`;
}

export function GTimePicker({
  value,
  onChange,
  disabled,
  label,
  id,
  required,
  placeholder = 'Select time…',
}: GTimePickerProps) {
  const cur = parse(value);
  const hourRef = useRef<HTMLDivElement>(null);
  const minRef = useRef<HTMLDivElement>(null);

  const set = (h: number, m: number, ap: Meridiem) => {
    UISound.tick();
    onChange(to24(h, m, ap));
  };

  // Scroll the selected hour/minute into view when the popover opens.
  const onOpen = (open: boolean) => {
    if (!open) return;
    requestAnimationFrame(() => {
      hourRef.current?.querySelector<HTMLElement>('.gtime-opt--active')?.scrollIntoView({ block: 'center' });
      minRef.current?.querySelector<HTMLElement>('.gtime-opt--active')?.scrollIntoView({ block: 'center' });
    });
  };

  return (
    <div className="relative w-full">
      {label && (
        <label htmlFor={id} className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider mb-1 block">
          {label} {required && <span className="text-red-400">*</span>}
        </label>
      )}
      <Popover.Root onOpenChange={onOpen}>
        <Popover.Trigger asChild>
          <button
            id={id}
            type="button"
            disabled={disabled}
            className="gtime-trigger flex items-center justify-between w-full px-3 text-xs text-left bg-[var(--bg-base)] border border-[var(--border)] rounded-lg hover:border-[var(--border-bright)] focus:outline-none transition-all h-10 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <span className={value ? 'text-[var(--text-primary)] font-medium' : 'text-[var(--text-tertiary)]'}>
              {display(value) || placeholder}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {value && !required && (
                <span onClick={(e) => { e.stopPropagation(); onChange(''); }} className="p-0.5 hover:text-red-400 rounded cursor-pointer" title="Clear">
                  <X size={12} />
                </span>
              )}
              <Clock size={14} className="text-[var(--text-tertiary)]" />
            </div>
          </button>
        </Popover.Trigger>

        <Popover.Portal>
          <Popover.Content align="start" sideOffset={6} style={{ zIndex: 10000 }} className="gtime-popover">
            <div className="gtime-cols">
              {/* Hours */}
              <div className="gtime-col">
                <div className="gtime-col__label">Hour</div>
                <div className="gtime-scroll" ref={hourRef}>
                  {HOURS.map((h) => (
                    <button
                      key={h}
                      type="button"
                      className={`gtime-opt${value && cur.h === h ? ' gtime-opt--active' : ''}`}
                      onClick={() => set(h, cur.m, cur.ap)}
                    >
                      {h}
                    </button>
                  ))}
                </div>
              </div>

              {/* Minutes */}
              <div className="gtime-col">
                <div className="gtime-col__label">Min</div>
                <div className="gtime-scroll" ref={minRef}>
                  {MINUTES.map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`gtime-opt${value && cur.m === m ? ' gtime-opt--active' : ''}`}
                      onClick={() => set(cur.h, m, cur.ap)}
                    >
                      {String(m).padStart(2, '0')}
                    </button>
                  ))}
                </div>
              </div>

              {/* AM / PM */}
              <div className="gtime-col">
                <div className="gtime-col__label">&nbsp;</div>
                <div className="gtime-ampm">
                  {(['AM', 'PM'] as Meridiem[]).map((ap) => (
                    <button
                      key={ap}
                      type="button"
                      className={value && cur.ap === ap ? 'is-active' : ''}
                      onClick={() => set(cur.h, cur.m, ap)}
                    >
                      {ap}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="gtime-footer">
              <Popover.Close asChild>
                <button type="button" className="gtime-done">Done</button>
              </Popover.Close>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
