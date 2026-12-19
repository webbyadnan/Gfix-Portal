// Approved department accent palette. Every accent is a saturated hue that
// reads clearly as a 4px strip and icon tint on the dark portal surfaces
// (--bg-surface #14171C), while all body text stays white/soft grey.
export const DEPARTMENT_ACCENT_COLORS = [
  '#F97316', // Orange
  '#EC4899', // Pink
  '#6366F1', // Indigo
  '#A855F7', // Purple
  '#EAB308', // Amber
  '#84CC16', // Lime
  '#06B6D4', // Cyan
  '#3B82F6', // Blue
  '#14B8A6', // Teal
  '#EF4444', // Red
] as const;

export const DEFAULT_DEPARTMENT_COLOR = DEPARTMENT_ACCENT_COLORS[0];

/** Returns the canonical palette value (upper-case) or null when not approved. */
export function normalizeDepartmentColor(color: unknown): string | null {
  if (typeof color !== 'string') return null;
  const upper = color.trim().toUpperCase();
  return (DEPARTMENT_ACCENT_COLORS as readonly string[]).includes(upper) ? upper : null;
}

/** First approved accent not present in `usedColors`, or cycles from the start. */
export function pickDepartmentColor(usedColors: Array<string | null | undefined>, offset = 0): string {
  const used = new Set(
    usedColors
      .map((c) => normalizeDepartmentColor(c))
      .filter((c): c is string => Boolean(c)),
  );
  const palette: readonly string[] = DEPARTMENT_ACCENT_COLORS;
  for (let i = 0; i < palette.length; i++) {
    const candidate = palette[(i + offset) % palette.length];
    if (!used.has(candidate)) return candidate;
  }
  return palette[offset % palette.length];
}
