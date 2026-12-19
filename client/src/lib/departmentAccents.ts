export interface DepartmentAccent {
  value: string;
  label: string;
}

/**
 * Approved department accent palette. Mirrors the server palette
 * (server/src/lib/departmentPalette.ts). Every swatch is a saturated hue that
 * stays legible as a 4px strip or icon tint on dark surfaces; card text always
 * remains white / soft grey.
 */
export const DEPARTMENT_ACCENTS: DepartmentAccent[] = [
  { value: '#F97316', label: 'Orange' },
  { value: '#EC4899', label: 'Pink' },
  { value: '#6366F1', label: 'Indigo' },
  { value: '#A855F7', label: 'Purple' },
  { value: '#EAB308', label: 'Amber' },
  { value: '#84CC16', label: 'Lime' },
  { value: '#06B6D4', label: 'Cyan' },
  { value: '#3B82F6', label: 'Blue' },
  { value: '#14B8A6', label: 'Teal' },
  { value: '#EF4444', label: 'Red' },
];

export const DEPARTMENT_ACCENT_VALUES = DEPARTMENT_ACCENTS.map((a) => a.value);

export const DEFAULT_DEPARTMENT_ACCENT = DEPARTMENT_ACCENTS[0].value;

export function isApprovedDepartmentAccent(color?: string | null): color is string {
  if (!color) return false;
  return DEPARTMENT_ACCENT_VALUES.includes(color.toUpperCase());
}

/** Next approved accent not currently used by any department. */
export function getNextDepartmentAccent(usedColors: Array<string | null | undefined>): string {
  const used = new Set(
    usedColors
      .filter((c): c is string => Boolean(c))
      .map((c) => c.toUpperCase()),
  );
  return DEPARTMENT_ACCENTS.find((a) => !used.has(a.value))?.value ?? DEFAULT_DEPARTMENT_ACCENT;
}

/**
 * Resolves a distinct approved accent per department (in the order given):
 * keeps a stored approved color if not already claimed, otherwise assigns the
 * next unused palette color, so no two cards share an accent.
 */
export function resolveDepartmentAccents(
  departments: Array<{ id: string; color?: string | null }>,
): Record<string, string> {
  const used = new Set<string>();
  const resolved: Record<string, string> = {};

  for (const dept of departments) {
    const stored = dept.color?.toUpperCase();
    if (stored && isApprovedDepartmentAccent(stored) && !used.has(stored)) {
      used.add(stored);
      resolved[dept.id] = stored;
      continue;
    }
    const next = DEPARTMENT_ACCENTS.find((a) => !used.has(a.value))?.value
      ?? DEPARTMENT_ACCENT_VALUES[Object.keys(resolved).length % DEPARTMENT_ACCENT_VALUES.length];
    used.add(next);
    resolved[dept.id] = next;
  }

  return resolved;
}
