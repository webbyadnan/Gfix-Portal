import { Inbox } from 'lucide-react';
import { GAvatar } from '../../components/ui/GAvatar';
import { StatusBadge } from '../../components/SupportWidget/shared';
import { timeAgo } from '../../components/SupportWidget/supportFormat';
import { categoryLabel, type SupportTicket } from '../../api/support';

/**
 * Left panel — the shared queue. Both OM and Sub-OM see identical contents;
 * ownership is shown per card rather than by filtering rows out, so everyone
 * can see what the team is working on.
 */
export default function TicketQueue({
  tickets,
  waitingCount,
  selectedId,
  currentUserId,
  isLoading,
  onSelect,
}: {
  tickets: SupportTicket[];
  waitingCount: number;
  selectedId: string | null;
  currentUserId: string;
  isLoading: boolean;
  onSelect: (t: SupportTicket) => void;
}) {
  return (
    <section className="sd-panel sd-queue">
      <div className="sd-panel-head">
        <div style={{ flex: 1, minWidth: 0 }}>
          <p className="sd-panel-title">Ticket Queue</p>
          <p className="sd-panel-sub">{tickets.length} open</p>
        </div>
        <span className="sd-counter" data-idle={waitingCount === 0}>
          {waitingCount === 0
            ? 'No one waiting'
            : `${waitingCount} ${waitingCount === 1 ? 'user' : 'users'} waiting`}
        </span>
      </div>

      <div className="sd-scroll">
        {isLoading && <div className="sw-empty">Loading queue…</div>}

        {!isLoading && tickets.length === 0 && (
          <div className="sw-empty">
            <Inbox size={20} style={{ marginBottom: 8, opacity: 0.6 }} />
            <div>The queue is empty.</div>
          </div>
        )}

        {tickets.map((t) => {
          const mine = t.assignedTo?.id === currentUserId;
          return (
            <button
              key={t.id}
              className="sd-card"
              data-selected={t.id === selectedId}
              onClick={() => onSelect(t)}
              type="button"
            >
              <div className="sd-card-top">
                <span className="sd-card-subject">{t.subject}</span>
                <StatusBadge status={t.status} />
              </div>

              <div className="sd-card-user">
                <GAvatar size="xs" name={t.user.name} src={t.user.avatarUrl} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {t.user.name} · {t.user.role}
                </span>
              </div>

              <div className="sd-card-meta">
                <span className="sw-ticketno">{t.ticketNumber}</span>
                <span>·</span>
                <span>{categoryLabel(t.category)}</span>
                <span>·</span>
                <span>{timeAgo(t.createdAt)}</span>
              </div>

              {t.assignedTo && (
                <span className="sd-claimed" data-mine={mine}>
                  {mine ? 'You are handling this' : `Claimed by ${t.assignedTo.name}`}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
