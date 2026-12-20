import React, { useState, useEffect } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, isToday, addMonths, subMonths } from 'date-fns';
import { UISound } from '../../lib/animatedUi';

export interface GDatePickerProps {
  value: string; // "YYYY-MM-DD" format
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  label?: string;
  id?: string;
}

export function GDatePicker({
  value,
  onChange,
  placeholder = 'Select date...',
  required = false,
  disabled = false,
  label,
  id
}: GDatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [viewDate, setViewDate] = useState<Date>(new Date());
  
  // Update view date when value changes
  useEffect(() => {
    if (value) {
      const parsed = new Date(value);
      if (!isNaN(parsed.getTime())) {
        setViewDate(parsed);
      }
    }
  }, [value]);

  const selectedDate = value ? new Date(value) : null;
  const currentMonthStart = startOfMonth(viewDate);
  const currentMonthEnd = endOfMonth(viewDate);
  
  // Calendar days grid calculation
  const startDayOfWeek = currentMonthStart.getDay(); // 0 is Sunday, 1 is Monday...
  const daysInMonth = eachDayOfInterval({ start: currentMonthStart, end: currentMonthEnd });
  
  // Pad previous month days
  const prevMonthDate = subMonths(viewDate, 1);
  const prevMonthEnd = endOfMonth(prevMonthDate);
  const prevDaysToKeep = startDayOfWeek; // e.g. if start is Wednesday (3), keep 3 days from prev month
  const prevDays: Date[] = [];
  for (let i = prevDaysToKeep - 1; i >= 0; i--) {
    const d = new Date(prevMonthEnd);
    d.setDate(prevMonthEnd.getDate() - i);
    prevDays.push(d);
  }

  // Pad next month days to make grid multiple of 7 (typically 42 cells)
  const nextMonthDate = addMonths(viewDate, 1);
  const totalCells = 42;
  const nextDaysToKeep = totalCells - (prevDays.length + daysInMonth.length);
  const nextDays: Date[] = [];
  for (let i = 1; i <= nextDaysToKeep; i++) {
    const d = new Date(nextMonthDate);
    d.setDate(i);
    nextDays.push(d);
  }

  const allDays = [...prevDays, ...daysInMonth, ...nextDays];

  const handleSelectDay = (day: Date) => {
    UISound.tick();
    // Format to YYYY-MM-DD in local time
    const yyyy = day.getFullYear();
    const mm = String(day.getMonth() + 1).padStart(2, '0');
    const dd = String(day.getDate()).padStart(2, '0');
    onChange(`${yyyy}-${mm}-${dd}`);
    setIsOpen(false);
  };

  const handlePrevMonth = () => {
    UISound.tick();
    setViewDate(subMonths(viewDate, 1));
  };

  const handleNextMonth = () => {
    UISound.tick();
    setViewDate(addMonths(viewDate, 1));
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('');
  };

  const formattedDisplay = selectedDate 
    ? selectedDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : '';

  return (
    <div className="relative w-full">
      {label && (
        <label htmlFor={id} className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider mb-1 block">
          {label} {required && <span className="text-red-400">*</span>}
        </label>
      )}
      <Popover.Root open={isOpen} onOpenChange={setIsOpen}>
        <Popover.Trigger asChild>
          <button
            id={id}
            type="button"
            disabled={disabled}
            className="gdate-trigger flex items-center justify-between w-full px-3 py-2 text-xs text-left bg-[var(--bg-base)] border border-[var(--border)] rounded-lg hover:border-[var(--border-bright)] focus:outline-none transition-all h-10 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <span className={formattedDisplay ? 'text-[var(--text-primary)]' : 'text-[var(--text-tertiary)]'}>
              {formattedDisplay || placeholder}
            </span>
            <div className="flex items-center gap-1.5 shrink-0 text-[var(--text-secondary)]">
              {value && !required && (
                <span 
                  onClick={handleClear}
                  className="p-0.5 hover:text-red-400 rounded transition-colors cursor-pointer"
                  title="Clear"
                >
                  <X size={12} />
                </span>
              )}
              <CalendarIcon size={14} className="text-[var(--text-tertiary)]" />
            </div>
          </button>
        </Popover.Trigger>

        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={6}
            style={{ zIndex: 10000 }}
            className="w-[280px] p-3.5 bg-[var(--bg-surface-2)] border border-[var(--border-bright)] rounded-xl shadow-lg flex flex-col gap-3 animate-in fade-in slide-in-from-top-2 duration-150"
          >
            {/* Header Controls */}
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1.5 hover:bg-[var(--bg-surface-3)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-md transition-colors cursor-pointer"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="text-xs font-semibold text-[var(--text-primary)] select-none">
                {viewDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
              </span>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1.5 hover:bg-[var(--bg-surface-3)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-md transition-colors cursor-pointer"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            {/* Days of Week Headers */}
            <div className="grid grid-cols-7 gap-1 text-center select-none">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day, idx) => (
                <span key={idx} className="text-[10px] font-semibold text-[var(--text-tertiary)]">
                  {day}
                </span>
              ))}
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-1">
              {allDays.map((day, idx) => {
                const isCurrentMonth = day.getMonth() === viewDate.getMonth();
                const isSel = selectedDate ? isSameDay(day, selectedDate) : false;
                const isTod = isToday(day);

                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectDay(day)}
                    className={`w-8 h-8 rounded-lg text-xs font-medium transition-all flex items-center justify-center relative cursor-pointer
                      ${!isCurrentMonth ? 'text-[var(--text-tertiary)] opacity-35 hover:bg-[var(--bg-surface-3)]/20' : ''}
                      ${isCurrentMonth && !isSel && !isTod ? 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-3)] hover:text-[var(--text-primary)]' : ''}
                      ${isTod && !isSel ? 'text-[var(--accent)] border border-[var(--accent)]/30 font-semibold' : ''}
                      ${isSel ? 'bg-[var(--accent)] text-[var(--bg-base)] font-bold shadow-md shadow-[var(--accent-glow)]' : ''}
                    `}
                  >
                    {day.getDate()}
                    {isTod && (
                      <span 
                        className={`absolute bottom-1.5 w-1 h-1 rounded-full ${isSel ? 'bg-[var(--bg-base)]' : 'bg-[var(--accent)]'}`} 
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Today Button */}
            <div className="flex items-center justify-between pt-1 border-t border-[var(--border)] text-[10px]">
              <button
                type="button"
                onClick={() => handleSelectDay(new Date())}
                className="text-[var(--accent)] hover:text-[var(--accent-hover)] font-semibold transition-colors cursor-pointer"
              >
                Today
              </button>
              <span className="text-[var(--text-tertiary)] select-none">
                Precision Selector
              </span>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  );
}
