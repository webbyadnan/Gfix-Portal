/**
 * Which support ticket this tab currently has open, if any.
 *
 * The server already suppresses notifications for a recipient whose viewing
 * heartbeat is fresh, which is the real fix. This closes the gap at the edges:
 * the window between opening a chat and the first heartbeat landing, and any
 * notification already in flight when the chat was opened. Without it a toast
 * can still pop for a message visibly arriving on screen.
 *
 * A module-level value rather than context: the only reader is a global
 * notification listener that must not re-subscribe every time a chat opens.
 */
let viewingTicketId: string | null = null;

export function setViewingTicket(id: string | null): void {
  viewingTicketId = id;
}

export function isViewingTicket(id: string | null | undefined): boolean {
  return !!id && viewingTicketId === id;
}
