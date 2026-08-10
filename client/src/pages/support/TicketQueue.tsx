import { AnimatePresence, motion as m } from 'framer-motion';
import { Inbox } from 'lucide-react';
import { GAvatar } from '../../components/ui/GAvatar';
import { PriorityBadge, StatusBadge } from '../../components/SupportWidget/shared';
import { timeAgo } from '../../components/SupportWidget/supportFormat';
import { categoryLabel, isOnline, type SupportTicket } from '../../api/support';
import { useTicker } from '../../hooks/useSupport';
import { DUR, EASE_OUT } from '../../lib/motion';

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
  // Re-render on a timer so "2m ago" advances on its own. Without it a card
  // rendered when the ticket arrived reads "just now" indefinitely.
  useTicker(30_000);

  return (
    <section className="sd-panel sd-queue">
      <div className="sd-panel-head">
        <div style={{ flex: 1, minWidth: 0 }}>
          <p className="sd-panel-title">Ticket Queue</p>
          <p className="sd-panel-sub">{tickets.length} open</p>
        </div>
        <m.span
          className="sd-counter"
          data-idle={waitingCount === 0}
          // Pulses while anyone is waiting, still when the queue is clear —
          // the one thing on this page worth pulling the eye.
          animate={waitingCount > 0 ? { scale: [1, 1.05, 1] } : { scale: 1 }}
          transition={
            waitingCount > 0
              ? { duration: 1.8, repeat: Infinity, ease: 'easeInOut' }
              : { duration: 0 }
          }
        >
          {waitingCount === 0
            ? 'No one waiting'
            : `${waitingCount} ${waitingCount === 1 ? 'user' : 'users'} waiting`}
        </m.span>
      </div>

      <div className="sd-scroll">
        {isLoading && <div className="sw-empty">Loading queue…</div>}

        {!isLoading && tickets.length === 0 && (
          <div className="sw-empty">
            <Inbox size={20} style={{ marginBottom: 8, opacity: 0.6 }} />
            <div>The queue is empty.</div>
          </div>
        )}

        <AnimatePresence initial={false}>
        {tickets.map((t, i) => {
          const mine = t.assignedTo?.id === currentUserId;
          return (
            <m.button
              key={t.id}
              className="sd-card"
              data-selected={t.id === selectedId}
              onClick={() => onSelect(t)}
              type="button"
              layout
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, height: 0, marginBottom: 0 }}
              transition={{ duration: DUR.med, ease: EASE_OUT, delay: Math.min(i * 0.03, 0.2) }}
            >
              <div className="sd-card-top">
                <span className="sd-card-subject">{t.subject}</span>
                <span style={{ display: 'inline-flex', gap: 4, flexShrink: 0 }}>
                  <PriorityBadge priority={t.priority} />
                  <StatusBadge status={t.status} />
                </span>
              </div>

              <div className="sd-card-user">
                <GAvatar size="xs" name={t.user.name} src={t.user.avatarUrl} onlineIndicator={isOnline(t.user)} />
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
            </m.button>
          );
        })}
        </AnimatePresence>
      </div>
    </section>
  );
}
