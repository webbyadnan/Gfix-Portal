import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence } from 'framer-motion';
import { Bot, Eye, Headset } from 'lucide-react';
import { GAvatar } from '../../components/ui/GAvatar';
import { Button } from '../../components/ui/GButton';
import { useToast } from '../../components/ui/Toast';
import {
  AttachmentList,
  Composer,
  MessageBubble,
  NoteBubble,
  PresenceBadge,
  StatusBadge,
  UnreadDivider,
} from '../../components/SupportWidget/shared';
import { clockTime, timeAgo, useScrollToBottom } from '../../components/SupportWidget/supportFormat';
import {
  categoryLabel,
  isOnline,
  supportApi,
  type SupportMessage,
  type SupportPriority,
  type SupportTicket,
  SUPPORT_PRIORITIES,
} from '../../api/support';
import {
  supportKeys,
  useSupportTicket,
  useSendSupportMessage,
  useReactToSupportMessage,
  useAddSupportNote,
  useMarkSupportRead,
  useCannedReplies,
} from '../../hooks/useSupport';

/**
 * Right panel — the agent's half of the conversation.
 *
 * Any ops user can open any ticket, but only the agent who claimed it gets a
 * composer. Everyone else sees the transcript read-only, which is what makes
 * "observe but don't join" work without a second permission concept.
 */
export default function SupportChat({
  ticket,
  currentUserId,
}: {
  ticket: SupportTicket | null;
  currentUserId: string;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data: detail, isLoading } = useSupportTicket(ticket?.id, !!ticket);
  const send = useSendSupportMessage(ticket?.id);
  const react = useReactToSupportMessage(ticket?.id);
  const addNote = useAddSupportNote(ticket?.id);
  const [replyingTo, setReplyingTo] = useState<SupportMessage | null>(null);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: supportKeys.queue });
    if (ticket) queryClient.invalidateQueries({ queryKey: supportKeys.ticket(ticket.id) });
  };

  const accept = useMutation({
    mutationFn: () => supportApi.acceptTicket(ticket!.id),
    onSuccess: () => toast.success('Ticket accepted — you are handling this.'),
    onError: (err: any) => {
      // 409 is the expected outcome of losing the race to another agent, not a
      // fault: tell them who won and let the refresh show the locked state.
      toast.error(err?.response?.data?.message ?? 'Could not accept this ticket.');
    },
    onSettled: invalidateAll,
  });

  const close = useMutation({
    mutationFn: () => supportApi.closeTicket(ticket!.id),
    onSuccess: () => toast.success('Chat closed. The user has been asked to rate it.'),
    onError: (err: any) => toast.error(err?.response?.data?.message ?? 'Could not close this chat.'),
    onSettled: invalidateAll,
  });

  const setPriority = useMutation({
    mutationFn: (p: SupportPriority) => supportApi.setPriority(ticket!.id, p),
    onError: (err: any) =>
      toast.error(err?.response?.data?.message ?? 'Could not change the priority.'),
    onSettled: invalidateAll,
  });

  // Hands the ticket back rather than closing it on someone still waiting.
  // The queue picks it straight back up, so the agent stepping away does not
  // have to choose between abandoning the user and dismissing them.
  const release = useMutation({
    mutationFn: () => supportApi.releaseTicket(ticket!.id),
    onSuccess: () => toast.success('Released. The ticket is back in the queue.'),
    onError: (err: any) =>
      toast.error(err?.response?.data?.message ?? 'Could not release this ticket.'),
    onSettled: invalidateAll,
  });

  const messages = useMemo(() => detail?.messages ?? [], [detail]);
  const notes = useMemo(() => detail?.notes ?? [], [detail]);

  // Notes and messages are separate tables but one conversation to read, so
  // they are interleaved by timestamp. A note filed at 14:02 has to appear
  // between the 14:01 and 14:05 messages or it loses the context it was
  // written about.
  const thread = useMemo(
    () =>
      [
        ...messages.map((m) => ({ kind: 'message' as const, at: m.createdAt, msg: m })),
        ...notes.map((n) => ({ kind: 'note' as const, at: n.createdAt, note: n })),
      ].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime()),
    [messages, notes],
  );

  const scrollRef = useScrollToBottom(thread.length);

  // Only the handling agent has unread state; an observer reading along must
  // not clear the user's receipts.
  const isHandling = !!ticket && ticket.assignedTo?.id === currentUserId;
  const unread = useMemo(
    () => messages.filter((msg) => msg.senderRole === 'user' && !msg.readAt),
    [messages],
  );
  const firstUnreadId = unread[0]?.id ?? null;

  useMarkSupportRead(ticket?.id, unread.length, isHandling);
  const { data: canned = [] } = useCannedReplies(isHandling);

  if (!ticket) {
    return (
      <section className="sd-panel">
        <div className="sd-placeholder">
          <span className="sd-placeholder-icon"><Headset size={22} /></span>
          <div>Select a ticket from the queue to view the conversation.</div>
        </div>
      </section>
    );
  }

  const isMine = ticket.assignedTo?.id === currentUserId;
  const isWaiting = ticket.status === 'WAITING';
  const isActive = ticket.status === 'IN_PROGRESS';
  const observing = isActive && !isMine;

  return (
    <section className="sd-panel">
      <div className="sd-panel-head">
        <GAvatar
          size="md"
          name={ticket.user.name}
          src={ticket.user.avatarUrl}
          onlineIndicator={isOnline(ticket.user)}
        />
        <div style={{ flex: 1, minWidth: 0 }}>
          <p className="sd-panel-title">{ticket.subject}</p>
          <p className="sd-panel-sub">
            {ticket.user.name} · {ticket.user.role} · {categoryLabel(ticket.category)} ·{' '}
            opened {timeAgo(ticket.createdAt)} · <PresenceBadge user={ticket.user} />
          </p>
        </div>
        {/* Retriage in place. Any ops user can do this, so a mislabelled
            ticket can be corrected by whoever notices rather than only by
            whoever eventually claims it. */}
        <div className="fw fw--auto fw--surface2">
        <select
          className="sd-prio-select"
          value={ticket.priority}
          aria-label="Priority"
          onChange={(e) => setPriority.mutate(e.target.value as SupportPriority)}
          disabled={setPriority.isPending}
        >
          {SUPPORT_PRIORITIES.map((p) => (
            <option key={p.value} value={p.value}>{p.label}</option>
          ))}
        </select>
        </div>
        <StatusBadge status={ticket.status} />

        {isWaiting && (
          <Button size="sm" onClick={() => accept.mutate()} loading={accept.isPending}>
            Accept
          </Button>
        )}
        {isActive && isMine && (
          <>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => release.mutate()}
              loading={release.isPending}
            >
              Release
            </Button>
            <Button size="sm" variant="ghost" onClick={() => close.mutate()} loading={close.isPending}>
              Close Chat
            </Button>
          </>
        )}
      </div>

      {/* The original request. Collapsible, and open by default only until the
          conversation starts: once there are messages the transcript is what
          the agent needs on screen, and a tall request block with a screenshot
          in it was squeezing the chat down to a line or two. */}
      <details className="sd-context" open={messages.length === 0}>
        <summary className="sd-context-summary">
          <span className="sd-context-label" style={{ marginBottom: 0 }}>Request</span>
          <span className="sd-context-peek">{ticket.description}</span>
        </summary>
        <div className="sd-context-body" style={{ marginTop: 'var(--space-2)' }}>
          {ticket.description}
        </div>
        {/* Screenshots attached when the ticket was raised. Usually the fastest
            route to understanding a "Portal Issue". */}
        {ticket.attachments.length > 0 && <AttachmentList items={ticket.attachments} />}
      </details>

      {ticket.aiChatContext && (
        <div className="sd-context">
          <details>
            <summary>
              <span className="sd-context-label" style={{ marginBottom: 0 }}>
                <Bot size={12} /> Escalated from AI chat — view transcript
              </span>
            </summary>
            <div className="sd-context-body" style={{ marginTop: 'var(--space-2)' }}>
              {ticket.aiChatContext}
            </div>
          </details>
        </div>
      )}

      <div className="sw-messages" ref={scrollRef} style={{ flex: 1, minHeight: 0 }}>
        {isLoading && <div className="sw-empty">Loading conversation…</div>}
        {!isLoading && messages.length === 0 && (
          <div className="sw-empty">
            {isWaiting ? 'Accept this ticket to start the conversation.' : 'No messages yet.'}
          </div>
        )}
        <AnimatePresence initial={false}>
          {thread.map((item) =>
            item.kind === 'note' ? (
              <NoteBubble
                key={`n-${item.note.id}`}
                note={item.note}
                meta={clockTime(item.note.createdAt)}
              />
            ) : (
              <div key={item.msg.id}>
                {item.msg.id === firstUnreadId && isHandling && (
                  <UnreadDivider count={unread.length} />
                )}
                <MessageBubble
                  message={item.msg}
                  // "Mine" is the agent's own side of the thread, so it sits right.
                  mine={item.msg.senderId === currentUserId}
                  meta={`${item.msg.sender?.name ?? ''} · ${clockTime(item.msg.createdAt)}`}
                  canInteract={isMine && isActive}
                  currentUserId={currentUserId}
                  onReply={setReplyingTo}
                  onReact={(messageId, emoji) => react.mutate({ messageId, emoji })}
                />
              </div>
            ),
          )}
        </AnimatePresence>
      </div>

      {isActive && isMine && (
        <Composer
          onSend={(text, opts) => {
            send.mutate({
              message: text,
              replyToId: replyingTo?.id,
              attachments: opts.attachments,
            });
            setReplyingTo(null);
          }}
          // Notes go to their own endpoint and table, never through sendMessage.
          allowInternal
          onSendNote={(text) => addNote.mutate(text)}
          onError={(msg) => toast.error(msg)}
          disabled={send.isPending}
          placeholder="Reply to the user…"
          replyingTo={replyingTo}
          onCancelReply={() => setReplyingTo(null)}
          cannedReplies={canned}
        />
      )}

      {observing && (
        <div className="sd-locked">
          <Eye size={14} />
          {ticket.assignedTo?.name} is handling this ticket — you can observe but not reply.
        </div>
      )}

      {isWaiting && (
        <div className="sd-locked">
          <Headset size={14} />
          Unclaimed. Accept the ticket to reply.
        </div>
      )}
    </section>
  );
}
