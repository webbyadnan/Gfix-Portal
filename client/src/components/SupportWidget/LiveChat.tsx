import { useMutation, useQueryClient } from '@tanstack/react-query';
import { GAvatar } from '../ui/GAvatar';
import { supportApi, type SupportTicket } from '../../api/support';
import { supportKeys, useSupportTicket, useSendSupportMessage } from '../../hooks/useSupport';
import { useAuth } from '../../hooks/useAuth';
import { ChatBubble, Composer } from './shared';
import { clockTime, useScrollToBottom } from './supportFormat';

/** Path B, step 3 — the user's half of the live conversation. */
export default function LiveChat({ ticket }: { ticket: SupportTicket }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: detail, isLoading } = useSupportTicket(ticket.id);
  const send = useSendSupportMessage(ticket.id);

  const close = useMutation({
    mutationFn: () => supportApi.closeTicket(ticket.id),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: supportKeys.active });
      queryClient.invalidateQueries({ queryKey: supportKeys.ticket(ticket.id) });
      queryClient.invalidateQueries({ queryKey: supportKeys.mine });
    },
  });

  const messages = detail?.messages ?? [];
  const scrollRef = useScrollToBottom(messages.length);
  const agent = ticket.assignedTo;

  return (
    <div className="sw-chat">
      {agent && (
        <div className="sw-agent">
          <GAvatar size="md" name={agent.name} src={agent.avatarUrl} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="sw-agent-name">{agent.name}</div>
            <div className="sw-agent-role">{agent.title}</div>
          </div>
          <button
            className="sw-backlink"
            onClick={() => close.mutate()}
            disabled={close.isPending}
            type="button"
          >
            Close Chat
          </button>
        </div>
      )}

      <div className="sw-messages" ref={scrollRef}>
        {isLoading && <div className="sw-empty">Loading conversation…</div>}

        {!isLoading && messages.length === 0 && (
          <ChatBubble
            mine={false}
            text={`Hi ${user?.name?.split(' ')[0] ?? 'there'} — I've picked up your request about "${ticket.subject}". How can I help?`}
          />
        )}

        {messages.map((m) => (
          <ChatBubble
            key={m.id}
            mine={m.senderId === user?.id}
            text={m.message}
            meta={clockTime(m.createdAt)}
          />
        ))}
      </div>

      <Composer onSend={(text) => send.mutate(text)} disabled={send.isPending} />
    </div>
  );
}
