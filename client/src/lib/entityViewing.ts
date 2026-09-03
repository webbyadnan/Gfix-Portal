/**
 * Tracks which entity (task, announcement, project, review, meeting, etc.)
 * this browser tab currently has open and active.
 *
 * Used by notification handlers to suppress redundant toasts and auto-clear
 * notifications that arrive while the user is actively viewing that entity.
 */
let viewingEntityId: string | null = null;

export function setViewingEntity(id: string | null): void {
  viewingEntityId = id;
}

export function isViewingEntity(id: string | null | undefined): boolean {
  return !!id && viewingEntityId === id;
}

export function getViewingEntity(): string | null {
  return viewingEntityId;
}
