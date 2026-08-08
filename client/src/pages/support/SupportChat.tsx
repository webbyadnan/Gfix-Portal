import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bot, Eye, Headset } from 'lucide-react';
import { GAvatar } from '../../components/ui/GAvatar';
import { Button } from '../../components/ui/GButton';
import { useToast } from '../../components/ui/Toast';
import { ChatBubble, Composer, StatusBadge } from '../../components/SupportWidget/shared';
import { clockTime, timeAgo, useScrollToBottom } from '../../components/SupportWidget/supportFormat';
import { categoryLabel, supportApi, type SupportTicket } from '../../api/support';
import { supportKeys, useSupportTicket, useSendSupportMessage } from '../../hooks/useSupport';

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

  const messages = detail?.messages ?? [];
  const scrollRef = useScrollToBottom(messages.length);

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
        <GAvatar size="md" name={ticket.user.name} src={ticket.user.avatarUrl} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <p className="sd-panel-title">{ticket.subject}</p>
          <p className="sd-panel-sub">
            {ticket.user.name} · {ticket.user.role} · {categoryLabel(ticket.category)} ·{' '}
            opened {timeAgo(ticket.createdAt)}
          </p>
        </div>
        <StatusBadge status={ticket.status} />

        {isWaiting && (
          <Button size="sm" onClick={() => accept.mutate()} loading={accept.isPending}>
            Accept
          </Button>
        )}
        {isActive && isMine && (
          <Button size="sm" variant="ghost" onClick={() => close.mutate()} loading={close.isPending}>
            Close Chat
          </Button>
        )}
      </div>

      {/* The original request, always visible — it is the thing being answered. */}
      <div className="sd-context">
        <div className="sd-context-label">Request</div>
        <div className="sd-context-body">{ticket.description}</div>
      </div>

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
        {messages.map((m) => (
          <ChatBubble
            key={m.id}
            // "Mine" is the agent's own side of the thread, so it sits right.
            mine={m.senderId === currentUserId}
            text={m.message}
            meta={`${m.sender?.name ?? ''} · ${clockTime(m.createdAt)}`}
          />
        ))}
      </div>

      {isActive && isMine && (
        <Composer onSend={(text) => send.mutate(text)} disabled={send.isPending} placeholder="Reply to the user…" />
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
