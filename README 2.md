prompt: WebSocket Real-Time messaging for GFix Portal

# GFix Portal — Real-Time Messaging via Socket.IO

## Overview

Convert the current REST-based messaging to full WebSocket (Socket.IO) real-time delivery. Currently, messages are sent via `POST /conversations/:id/messages` and the recipient only gets a badge bump — the actual message content is never pushed in real-time.

## Prisma Schema Changes

Add to `schema.prisma`:

```prisma
model Conversation {
  id          String    @id @default(cuid())
  participants String[] // userIds
  lastMessage Json?     // { content, senderId, createdAt }
  unreadCount Json?     // { [userId]: number }
  mutedBy     String[]
  deletedBy   String[]
  clearedBy   String[]
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt
  messages    Message[]
}

model Message {
  id            String   @id @default(cuid())
  conversation  Conversation @relation(fields: [conversationId], references: [id])
  conversationId String
  senderId      String
  content       String?
  attachments   Json?    // [{ url, type, name }]
  replyTo       Json?    // { id, senderId, content }
  deleted       Boolean  @default(false)
  deletedFor    String[]
  createdAt     DateTime @default(now())
}
Architecture Changes
1. Backend: Socket Event Handlers (backend/socket/socket.ts)
Add inside io.on('connection', ...):
chat:send
Verify user is participant in conversation (query Prisma: findUnique with participants array-contains)
Create message in Prisma (create on Message model)
Update conversation: lastMessage, unreadCount[recipient]++, updatedAt, remove from clearedBy/deletedBy
Populate sender info from users table
Emit chat:message to both participants' rooms (sender gets confirmation, recipient gets real-time delivery)
Attach sender user data to message object before emitting
If recipient is muted (in mutedBy array), skip notification
chat:typing
Get conversation, verify participant
Find other participant(s)
Emit chat:typing to other participant's room
chat:markRead
Set unreadCount[userId] = 0 in conversation (Prisma update on conversation)
Emit chat:read to the other participant's room
2. Backend: Socket Events Emitted (in routes too)
Server → Client events:
Event	Payload
chat:message	{ conversationId, message }
chat:typing	{ conversationId, userId, isTyping }
chat:read	{ conversationId, userId }
chat:deleted	{ conversationId, messageId, scope }
chat:cleared	{ conversationId, clearedBy }
chat:conversationDeleted	{ conversationId, deletedBy }
chat:muted	{ conversationId, userId, muted }
Emit from REST route handlers too so socket events fire even when REST endpoints are used (legacy fallback or file uploads).
3. Frontend: Socket Context (frontend/src/context/SocketContext.tsx)
interface ChatContextValue {
  socket: Socket | null;
  connected: boolean;
  typingUsers: Record<string, boolean>; // key: `${conversationId}:${userId}`
  chatSend: (conversationId: string, content?: string, replyTo?: string, attachments?: any[]) => void;
  chatTyping: (conversationId: string, isTyping: boolean) => void;
  chatMarkRead: (conversationId: string) => void;
}
Connect with Supabase JWT token in auth: { token }
Listen for chat:message → dispatch window.dispatchEvent(new CustomEvent('chat:message', ...))
Listen for chat:typing → update typingUsers state (auto-clear after 3s)
Listen for chat:read, chat:deleted, chat:cleared, chat:conversationDeleted, chat:muted → dispatch custom events
Expose chatSend, chatTyping, chatMarkRead helper methods
4. Frontend: Messages.tsx Changes
Replace handleSend — call chatSend() from socket context instead of REST messagesAPI.sendMessage(). Optimistically add message with tempId (crypto.randomUUID()), replace on chat:message confirmation (match by tempId).
Add real-time listener useEffect:
chat:message — if for active conv: add/update message, reorder sidebar; else: bump unread badge
chat:deleted — if for active conv: remove message from state
chat:cleared — if for active conv: clear messages array
chat:read — update read status in UI
chat:muted — update mute icon in sidebar
Typing indicator — consume typingUsers from SocketContext, show "User is typing..." in chat header when typingUsers[\${conversationId}:${otherUserId}\`]`
Mark read on open — call chatMarkRead(conv.id) inside openConversation()
Typing on input — debounced chatTyping(convId, true) on keystart, chatTyping(convId, false) after 1s idle
5. Unread Count Updates
Replace the newMessage socket badge hack. Sidebar/badge unread count is now updated from chat:message event payload (increment unreadCount[userId] locally). Keep REST GET /unread-count as fallback on page load only.
6. Persistence Note
Prisma writes remain — WebSocket is the delivery mechanism, PostgreSQL is still the source of truth. On page refresh, fetch history via REST GET /conversations/:id. The socket is only for live updates.
Implementation Order
Prisma schema — Add Conversation + Message models, run npx prisma migrate dev
Backend socket handlers — Add chat:* event handlers to socket.ts
Backend route socket emits — Add socket.io emit calls in REST route handlers for delete/clear/mute operations
Socket Context — Add listeners, expose chatSend, chatTyping, chatMarkRead
Messages.tsx — Replace REST send with socket send, add listener effects, add typing indicator, mark-read on open
Remove newMessage badge hack — Replace with chat:message driven unread updates