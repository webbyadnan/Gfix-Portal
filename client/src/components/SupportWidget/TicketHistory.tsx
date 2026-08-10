import { useState } from 'react';
import { ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { categoryLabel } from '../../api/support';
import { useMyTickets, useSupportTicket, useTicker } from '../../hooks/useSupport';
import { AttachmentList, ChatBubble, PriorityBadge, StatusBadge } from './shared';
import { clockTime, timeAgo } from './supportFormat';
import { useAuth } from '../../hooks/useAuth';

export default function TicketHistory() {
  const [openId, setOpenId] = useState<string | null>(null);
  const { data: tickets = [], isLoading } = useMyTickets(true);
  useTicker(30_000);

  if (openId) return <TicketDetail id={openId} onBack={() => setOpenId(null)} />;

  if (isLoading) return <div className="sw-empty">Loading your tickets…</div>;
  if (tickets.length === 0) {
    return <div className="sw-empty">You haven&apos;t raised any support requests yet.</div>;
  }

  return (
    <div className="sw-list">
      {tickets.map((t) => (
        <button key={t.id} className="sw-listitem" onClick={() => setOpenId(t.id)} type="button">
          <div className="sw-listitem-main">
            <div className="sw-listitem-title">{t.subject}</div>
            <div className="sw-listitem-sub">
              <span className="sw-ticketno">{t.ticketNumber}</span>
              <span>·</span>
              <span>{categoryLabel(t.category)}</span>
              <span>·</span>
              <span>{timeAgo(t.createdAt)}</span>
            </div>
          </div>
          <StatusBadge status={t.status} />
          <ChevronRight size={16} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
        </button>
      ))}
    </div>
  );
}

function TicketDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const { user } = useAuth();
  // Read-only history: no live subscription needed for a closed ticket, but the
  // hook handles the open case too, so one code path covers both.
  const { data: ticket, isLoading } = useSupportTicket(id);

  if (isLoading || !ticket) return <div className="sw-empty">Loading…</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
      <button className="sw-backlink" onClick={onBack} type="button">
        <ChevronLeft size={14} /> All tickets
      </button>

      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          <span className="sw-ticketno">{ticket.ticketNumber}</span>
          <PriorityBadge priority={ticket.priority} />
          <StatusBadge status={ticket.status} />
        </div>
        <div style={{ fontSize: 'var(--text-md)', fontWeight: 600, color: 'var(--text-primary)', marginTop: 4 }}>
          {ticket.subject}
        </div>
        <div className="sw-listitem-sub">
          <span>{categoryLabel(ticket.category)}</span>
          <span>·</span>
          <span>{timeAgo(ticket.createdAt)}</span>
          {ticket.assignedTo && (
            <>
              <span>·</span>
              <span>Handled by {ticket.assignedTo.name}</span>
            </>
          )}
        </div>
      </div>

      <div className="sw-note">
        {ticket.description}
        {ticket.attachments.length > 0 && <AttachmentList items={ticket.attachments} />}
      </div>

      {ticket.aiChatContext && (
        <div>
          <div className="sw-label" style={{ marginBottom: 'var(--space-2)' }}>AI conversation</div>
          <div className="sw-transcript">{ticket.aiChatContext}</div>
        </div>
      )}

      <div>
        <div className="sw-label" style={{ marginBottom: 'var(--space-2)' }}>Transcript</div>
        {ticket.messages.length === 0 ? (
          <div className="sw-empty" style={{ padding: 'var(--space-4)' }}>No messages were exchanged.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
            {ticket.messages.map((m) => (
              <ChatBubble
                key={m.id}
                mine={m.senderId === user?.id}
                text={m.message}
                meta={`${m.sender?.name ?? ''} · ${clockTime(m.createdAt)}`}
              />
            ))}
          </div>
        )}
      </div>

      {ticket.rating && (
        <div>
          <div className="sw-label" style={{ marginBottom: 'var(--space-2)' }}>Your rating</div>
          <div className="sw-ticketmeta">
            <div className="sw-stars">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star
                  key={n}
                  size={16}
                  style={{ color: n <= ticket.rating!.stars ? 'var(--warning)' : 'var(--text-tertiary)' }}
                  fill={n <= ticket.rating!.stars ? 'currentColor' : 'none'}
                />
              ))}
            </div>
            {ticket.rating.note && (
              <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                {ticket.rating.note}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
