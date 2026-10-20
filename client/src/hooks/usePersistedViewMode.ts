import { useCallback, useState } from 'react';

/**
 * A view-mode choice (board / list / gantt, grid / list, …) that survives
 * navigation, reloads, and re-login.
 *
 * Without this, view mode lives in component state, so every trip to another
 * page — or a fresh login — drops the user back on the default view even
 * though they had deliberately changed it.
 *
 * Follows the `gfix-om-view` pattern in layout/Sidebar.tsx: a `gfix-` prefixed
 * key and try/catch around storage (private browsing or disabled storage must
 * never break the page). On top of that the stored value is validated against
 * `allowed` — a stale entry written before a view was added, removed, or
 * renamed would otherwise leave the toggle with no active button.
 *
 * @param storageKey localStorage key, e.g. 'gfix-project-task-view'
 * @param allowed the valid values for this toggle
 * @param fallback used when nothing is stored or the stored value is unknown
 */
export function usePersistedViewMode<T extends string>(
  storageKey: string,
  allowed: readonly T[],
  fallback: T,
): [T, (next: T) => void] {
  const [view, setViewState] = useState<T>(() =>
    readPersistedViewMode(storageKey, allowed, fallback),
  );

  const setView = useCallback(
    (next: T) => {
      setViewState(next);
      try {
        localStorage.setItem(storageKey, next);
      } catch {
        /* Non-fatal — the state still applies for this session. */
      }
    },
    [storageKey],
  );

  return [view, setView];
}

/**
 * Read-only counterpart for surfaces whose value is derived rather than held in
 * state (the projects pages keep `view` in the URL so links stay shareable).
 * Callers fall back on this only when the URL carries no explicit view, then
 * persist their choice with `persistViewMode`.
 */
export function readPersistedViewMode<T extends string>(
  storageKey: string,
  allowed: readonly T[],
  fallback: T,
): T {
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored !== null && (allowed as readonly string[]).includes(stored)) {
      return stored as T;
    }
  } catch {
    /* Storage unavailable — use the fallback. */
  }
  return fallback;
}

/** Write a view-mode choice. Never throws — matching usePersistedViewMode. */
export function persistViewMode(storageKey: string, value: string): void {
  try {
    localStorage.setItem(storageKey, value);
  } catch {
    /* Non-fatal — the state still applies for this session. */
  }
}
