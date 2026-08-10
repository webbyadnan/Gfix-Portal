import { useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import PageShell, { CHAT_MAIN_STYLE } from '../../components/layout/PageShell';
import { useAuth } from '../../hooks/useAuth';
import {
  useSupportQueue,
  useSupportQueueHistory,
  useIsSupportAgent,
  useIsSupportOnly,
} from '../../hooks/useSupport';
import TicketQueue from './TicketQueue';
import SupportChat from './SupportChat';
import AgentRatings from './AgentRatings';
import SupportAnalytics from './SupportAnalytics';
import { StatusBadge } from '../../components/SupportWidget/shared';
import { timeAgo } from '../../components/SupportWidget/supportFormat';
import { categoryLabel } from '../../api/support';
import './SupportDashboard.css';

type Tab = 'queue' | 'history' | 'ratings' | 'analytics';

export default function SupportDashboard() {
  const { user } = useAuth();
  const isAgent = useIsSupportAgent();
  const supportOnly = useIsSupportOnly();
  const [tab, setTab] = useState<Tab>('queue');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data, isLoading } = useSupportQueue(isAgent && tab === 'queue');
  const { data: history = [], isLoading: historyLoading } = useSupportQueueHistory(
    isAgent && tab === 'history',
  );

  const tickets = useMemo(() => data?.tickets ?? [], [data]);
  const selected = tickets.find((t) => t.id === selectedId) ?? null;

  // A ticket that closes leaves the open queue entirely. Without this the right
  // panel would keep rendering a stale copy of a conversation that has ended.
  useEffect(() => {
    if (selectedId && tickets.length > 0 && !tickets.some((t) => t.id === selectedId)) {
      setSelectedId(null);
    }
  }, [tickets, selectedId]);

  // Route guard. The sidebar hides the link for everyone else, but the URL is
  // still typeable, so the page enforces it too.
  if (user && !isAgent) return <Navigate to="/" replace />;

  return (
    <PageShell title="Support" mainStyle={CHAT_MAIN_STYLE}>
      <div className="sd-tabs">
        <button className="sd-tab" data-active={tab === 'queue'} onClick={() => setTab('queue')} type="button">
          Live Queue
        </button>
        <button className="sd-tab" data-active={tab === 'history'} onClick={() => setTab('history')} type="button">
          History
        </button>
        <button className="sd-tab" data-active={tab === 'ratings'} onClick={() => setTab('ratings')} type="button">
          My Ratings
        </button>
        {/* Team analytics is a management rollup, so a Support Agent appointed
            purely to answer tickets does not get it. The endpoint refuses them
            too, so hiding the tab matches what the server would do anyway. */}
        {!supportOnly && (
          <button className="sd-tab" data-active={tab === 'analytics'} onClick={() => setTab('analytics')} type="button">
            Analytics
          </button>
        )}
      </div>

      {tab === 'queue' && (
        <div
          className="sd-shell"
          data-has-open={!!selected}
          style={{ flex: 1, minHeight: 0, padding: 'var(--space-5)' }}
        >
          <TicketQueue
            tickets={tickets}
            waitingCount={data?.waitingCount ?? 0}
            selectedId={selectedId}
            currentUserId={user?.id ?? ''}
            isLoading={isLoading}
            onSelect={(t) => setSelectedId(t.id)}
          />
          <SupportChat ticket={selected} currentUserId={user?.id ?? ''} />
        </div>
      )}

      {tab === 'history' && (
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 'var(--space-5)' }}>
          <section className="sd-panel">
            <div className="sd-panel-head">
              <div style={{ flex: 1 }}>
                <p className="sd-panel-title">Closed tickets</p>
                <p className="sd-panel-sub">Most recent 50</p>
              </div>
            </div>
            <div className="sd-scroll">
              {historyLoading && <div className="sw-empty">Loading…</div>}
              {!historyLoading && history.length === 0 && (
                <div className="sw-empty">No closed tickets yet.</div>
              )}
              {history.map((t) => (
                <div className="sd-card" key={t.id} style={{ cursor: 'default' }}>
                  <div className="sd-card-top">
                    <span className="sd-card-subject">{t.subject}</span>
                    <StatusBadge status={t.status} />
                  </div>
                  <div className="sd-card-meta">
                    <span className="sw-ticketno">{t.ticketNumber}</span>
                    <span>·</span>
                    <span>{t.user.name}</span>
                    <span>·</span>
                    <span>{categoryLabel(t.category)}</span>
                    {t.assignedTo && (
                      <>
                        <span>·</span>
                        <span>Handled by {t.assignedTo.name}</span>
                      </>
                    )}
                    {t.closedAt && (
                      <>
                        <span>·</span>
                        <span>closed {timeAgo(t.closedAt)}</span>
                      </>
                    )}
                    {t.rating && (
                      <>
                        <span>·</span>
                        <span style={{ color: 'var(--warning)' }}>{t.rating.stars}★</span>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {tab === 'ratings' && (
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 'var(--space-5)' }}>
          <section className="sd-panel">
            <div className="sd-panel-head">
              <div style={{ flex: 1 }}>
                <p className="sd-panel-title">My support ratings</p>
                <p className="sd-panel-sub">Feedback from users on chats you handled</p>
              </div>
            </div>
            <AgentRatings />
          </section>
        </div>
      )}

      {tab === 'analytics' && (
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 'var(--space-5)' }}>
          <SupportAnalytics />
        </div>
      )}
    </PageShell>
  );
}
