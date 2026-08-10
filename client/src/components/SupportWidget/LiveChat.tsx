import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence } from 'framer-motion';
import { GAvatar } from '../ui/GAvatar';
import { supportApi, isOnline, type SupportMessage, type SupportTicket } from '../../api/support';
import {
  supportKeys,
  useSupportTicket,
  useSendSupportMessage,
  useReactToSupportMessage,
  useMarkSupportRead,
} from '../../hooks/useSupport';
import { useAuth } from '../../hooks/useAuth';
import { ChatBubble, Composer, MessageBubble, PresenceBadge, UnreadDivider } from './shared';
import { clockTime, useScrollToBottom } from './supportFormat';

/** Path B, step 3 — the user's half of the live conversation. */
export default function LiveChat({ ticket }: { ticket: SupportTicket }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: detail, isLoading } = useSupportTicket(ticket.id);
  const send = useSendSupportMessage(ticket.id);
  const react = useReactToSupportMessage(ticket.id);
  const [replyingTo, setReplyingTo] = useState<SupportMessage | null>(null);

  const close = useMutation({
    mutationFn: () => supportApi.closeTicket(ticket.id),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: supportKeys.active });
      queryClient.invalidateQueries({ queryKey: supportKeys.ticket(ticket.id) });
      queryClient.invalidateQueries({ queryKey: supportKeys.mine });
    },
  });

  const messages = useMemo(() => detail?.messages ?? [], [detail]);

  // Agent messages this user hasn't read yet — drives both the divider and the
  // receipt we send back.
  const unread = useMemo(
    () => messages.filter((msg) => msg.senderRole === 'support' && !msg.readAt),
    [messages],
  );
  const firstUnreadId = unread[0]?.id ?? null;

  useMarkSupportRead(ticket.id, unread.length, true);

  const scrollRef = useScrollToBottom(messages.length);
  const agent = ticket.assignedTo;

  return (
    <div className="sw-chat">
      {agent && (
        <div className="sw-agent">
          <GAvatar size="md" name={agent.name} src={agent.avatarUrl} onlineIndicator={isOnline(agent)} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="sw-agent-name">{agent.name}</div>
            <div className="sw-agent-role">
              {agent.title} · <PresenceBadge user={agent} />
            </div>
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
            text={`Hi ${user?.name?.split(' ')[0] ?? 'there'}, I've picked up your request about "${ticket.subject}". How can I help?`}
          />
        )}

        <AnimatePresence initial={false}>
          {messages.map((msg) => (
            <div key={msg.id}>
              {msg.id === firstUnreadId && <UnreadDivider count={unread.length} />}
              <MessageBubble
                message={msg}
                mine={msg.senderId === user?.id}
                meta={clockTime(msg.createdAt)}
                canInteract
                currentUserId={user?.id ?? ''}
                onReply={setReplyingTo}
                onReact={(messageId, emoji) => react.mutate({ messageId, emoji })}
              />
            </div>
          ))}
        </AnimatePresence>
      </div>

      <Composer
        onSend={(text, opts) => {
          send.mutate({
            message: text,
            replyToId: replyingTo?.id,
            attachments: opts.attachments,
          });
          setReplyingTo(null);
        }}
        disabled={send.isPending}
        replyingTo={replyingTo}
        onCancelReply={() => setReplyingTo(null)}
      />
    </div>
  );
}
