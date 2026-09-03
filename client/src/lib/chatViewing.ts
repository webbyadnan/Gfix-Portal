/**
 * Tracks which conversation/chat thread this browser tab currently has open and active.
 *
 * Used by notification handlers (toast, browser notifications, badge updates)
 * to suppress notifications for the chat thread the user is already actively looking at.
 */
let viewingConversationId: string | null = null;

export function setViewingConversation(id: string | null): void {
  viewingConversationId = id;
}

export function isViewingConversation(id: string | null | undefined): boolean {
  return !!id && viewingConversationId === id;
}

export function getViewingConversation(): string | null {
  return viewingConversationId;
}
