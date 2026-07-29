import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useLocation } from 'react-router-dom';
import { Megaphone, Pin, PinOff, Plus, CheckCheck, Trash2 } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { announcementsApi, type Announcement } from '../../api/announcements';
import { useAuth } from '../../hooks/useAuth';
import { AnnouncementCardSkeleton } from '../../components/ui/Skeleton';
import { GAvatar } from '../../components/ui/GAvatar';
import { useToast } from '../../components/ui/Toast';
import '../tasks.css';
import '../phase6.css';

function relativeTime(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.round(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.round(diff / 3600)}h ago`;
  if (diff < 172800) return 'Yesterday';
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function stripHtml(html: string): string {
  const text = html.replace(/<[^>]*>/g, '');
  return text
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export default function AnnouncementsList() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['announcements', 'list', 1],
    queryFn: () => announcementsApi.getMyList(1, 50),
    staleTime: 5 * 60_000,
  });

  const markAllReadMutation = useMutation({
    mutationFn: announcementsApi.markAllAsRead,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['announcements'] });
      toast.success('All announcements marked as read.');
    },
  });

  const clearAllMutation = useMutation({
    mutationFn: announcementsApi.clearAll,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['announcements'] });
      toast.success('All announcements cleared.');
    },
  });

  const pinMutation = useMutation({
    mutationFn: announcementsApi.togglePin,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['announcements'] });
    },
    onError: () => toast.error('Failed to update pin.'),
  });

  const canPin = !!(user?.role === 'CEO' || user?.role === 'MD' || user?.isOM);
  const canPost = canPin || user?.role === 'LEADER';
  const createPath = (user?.role === 'CEO' || user?.role === 'MD' || user?.isOM) ? '/ceo/announcements/new' : '/leader/announcements/new';

  const allAnns = data?.data ?? [];
  const pinned  = allAnns.filter(a => a.isPinned);
  const regular = allAnns.filter(a => !a.isPinned);
  const hasUnread = allAnns.some(a => !a.readBy.includes(user?.id ?? ''));

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Announcements" />
        <main className="page-area">
          <div className="p6-page">
            <div className="p6-header">
              <div className="p6-header__left">
                <h1>Announcements</h1>
                <p>Updates and news from the organisation</p>
              </div>
              <div className="p6-header__actions" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                {hasUnread && (
                  <button
                    onClick={() => markAllReadMutation.mutate()}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--accent)', background: 'var(--accent-muted, rgba(37,99,235,0.08))', border: '1px solid var(--accent)', borderRadius: 6, padding: '6px 14px', cursor: 'pointer', fontFamily: 'var(--font-sans)' }}
                  >
                    <CheckCheck size={14} />
                    Mark all read
                  </button>
                )}
                <button
                  onClick={() => clearAllMutation.mutate()}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--danger)', background: 'var(--danger-muted)', border: '1px solid var(--danger)', borderRadius: 6, padding: '6px 14px', cursor: 'pointer', fontFamily: 'var(--font-sans)' }}
                >
                  <Trash2 size={14} />
                  Clear all
                </button>
                {canPost && (
                  <button className="tasks-btn tasks-btn--primary" style={{ width: 'auto', height: 34 }} onClick={() => navigate(createPath)}>
                    <Plus size={14} /> Post Announcement
                  </button>
                )}
              </div>
            </div>

            {isLoading && <AnnouncementCardSkeleton count={4} />}
            {isError   && <div style={{ color: 'var(--danger)', fontSize: 13 }}>Failed to load announcements.</div>}

            {/* Pinned section */}
            {pinned.length > 0 && (
              <div style={{ marginBottom: 12 }}>
                <div className="ann-feed__section-label" style={{ marginBottom: 8 }}>Pinned</div>
                <div className="ann-feed">
                  {pinned.map(ann => (
                    <FeedCard
                      key={ann.id}
                      ann={ann}
                      userId={user?.id ?? ''}
                      canPin={canPin}
                      onPin={() => pinMutation.mutate(ann.id)}
                      onClick={() => navigate(`${pathname.replace(/\/$/, '')}/${ann.id}`)}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Regular section */}
            {regular.length > 0 && (
              <div className="ann-feed">
                {regular.map(ann => (
                  <FeedCard
                    key={ann.id}
                    ann={ann}
                    userId={user?.id ?? ''}
                    canPin={canPin}
                    onPin={() => pinMutation.mutate(ann.id)}
                    onClick={() => navigate(`${pathname.replace(/\/$/, '')}/${ann.id}`)}
                  />
                ))}
              </div>
            )}

            {!isLoading && data?.data.length === 0 && (
              <div className="p6-empty">
                <div className="p6-empty__icon"><Megaphone size={36} /></div>
                <div className="p6-empty__title">No announcements</div>
                <div className="p6-empty__sub">Check back later for updates and news.</div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

function FeedCard({ ann, userId, canPin, onPin, onClick }: { ann: Announcement; userId: string; canPin: boolean; onPin: () => void; onClick: () => void }) {
  const unread = !ann.readBy.includes(userId);
  return (
    <div className={`ann-card${ann.isPinned ? ' ann-card--pinned' : ''}`}>
      <div className="ann-card__inner">
        <div className="ann-card__header">
          <GAvatar src={ann.author.avatarUrl} name={ann.author.name} size="xs" />
          <div className="ann-card__header-meta">
            <span className="ann-card__author-name">{ann.author.name}</span>
            <span className="ann-card__timestamp">{relativeTime(ann.createdAt)}</span>
          </div>
        </div>
        <div className="ann-card__title">
          {ann.isPinned && <Pin size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />}
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ann.title}</span>
          {unread && <span className="ann-card__unread-dot" />}
        </div>
        <div className="ann-card__snippet">{stripHtml(ann.body)}</div>
        <div className="ann-card__footer">
          <span className="ann-card__read-link" onClick={onClick} role="button" tabIndex={0} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && onClick()}>
            Read more →
          </span>
          <div className="ann-card__actions">
            {canPin && (
              <button
                type="button"
                className={`ann-card__pin-btn${ann.isPinned ? ' ann-card__pin-btn--pinned' : ''}`}
                title={ann.isPinned ? 'Unpin' : 'Pin'}
                onClick={e => { e.stopPropagation(); onPin(); }}
              >
                {ann.isPinned ? <PinOff size={14} /> : <Pin size={14} />}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
