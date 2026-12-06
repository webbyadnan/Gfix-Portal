// The user's time-format choice: follow the device ("auto"), or force a 12- or
// 24-hour clock. Kept at module scope so plain helper functions (not just
// components) can format times without threading the preference through props.
export type TimeFormatPreference = 'auto' | '12' | '24';

let preference: TimeFormatPreference = 'auto';

export function normalizeTimeFormat(value: unknown): TimeFormatPreference {
  return value === '12' || value === '24' ? value : 'auto';
}

export function setTimeFormatPreference(value: unknown): void {
  preference = normalizeTimeFormat(value);
}

export function getTimeFormatPreference(): TimeFormatPreference {
  return preference;
}

/** Adds the chosen hour cycle to any Intl date/time options object. */
export function withTimeFormat(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormatOptions {
  if (preference === '12') return { ...options, hour12: true };
  if (preference === '24') return { ...options, hour12: false };
  return options;
}

/** Formats just the time-of-day using the user's preference. */
export function formatTimeOfDay(
  value: string | number | Date,
  options: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' },
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString(undefined, withTimeFormat(options));
}
