import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useLocation } from 'react-router-dom';
import { Megaphone, Pin, PinOff, Plus, CheckCheck, Trash2, Search, X, Bell, Globe, Building2, Sparkles, ArrowRight } from 'lucide-react';
import { announcementsApi, type Announcement } from '../../api/announcements';
import { useAuth } from '../../hooks/useAuth';
import { AnnouncementCardSkeleton } from '../../components/ui/Skeleton';
import { GAvatar } from '../../components/ui/GAvatar';
import { useToast } from '../../components/ui/Toast';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import PageShell from '../../components/layout/PageShell';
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

type FilterTab = 'ALL' | 'UNREAD' | 'PINNED' | 'ORG';

export default function AnnouncementsList() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<FilterTab>('ALL');
  const [showClearAllConfirm, setShowClearAllConfirm] = useState(false);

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
  const userId = user?.id ?? '';

  // Stats calculation
  const totalCount = allAnns.length;
  const unreadCount = allAnns.filter(a => !a.readBy.includes(userId)).length;
  const pinnedCount = allAnns.filter(a => a.isPinned).length;
  const orgCount = allAnns.filter(a => !a.departmentId).length;

  // Filtered announcements
  const filteredAnns = useMemo(() => {
    return allAnns.filter(ann => {
      // Tab filter
      if (activeTab === 'UNREAD' && ann.readBy.includes(userId)) return false;
      if (activeTab === 'PINNED' && !ann.isPinned) return false;
      if (activeTab === 'ORG' && ann.departmentId) return false;

      // Search filter
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const titleMatch = ann.title.toLowerCase().includes(query);
        const bodyMatch = stripHtml(ann.body).toLowerCase().includes(query);
        const authorMatch = ann.author.name.toLowerCase().includes(query);
        return titleMatch || bodyMatch || authorMatch;
      }

      return true;
    });
  }, [allAnns, activeTab, searchQuery, userId]);

  const handleOpenAnnouncement = (annId: string) => {
    qc.setQueriesData({ queryKey: ['announcements', 'list'] }, (old: any) => {
      if (!old || !old.data) return old;
      return {
        ...old,
        data: old.data.map((item: Announcement) =>
          item.id === annId && !item.readBy.includes(userId)
            ? { ...item, readBy: [...item.readBy, userId] }
            : item
        ),
      };
    });
    navigate(`${pathname.replace(/\/$/, '')}/${annId}`);
  };

  const pinnedFiltered = filteredAnns.filter(a => a.isPinned);
  const regularFiltered = filteredAnns.filter(a => !a.isPinned);

  return (
    <PageShell title="Announcements">
      <div className="p6-page">
        {/* Page Header */}
        <div className="p6-header">
          <div className="p6-header__left">
            <h1>Announcements</h1>
            <p>Official company broadcasts, department news, and organizational updates</p>
          </div>
          {canPost && (
            <div className="p6-header__actions">
              <button className="tasks-btn tasks-btn--primary" style={{ width: 'auto', height: 36, padding: '0 16px' }} onClick={() => navigate(createPath)}>
                <Plus size={15} /> Post Announcement
              </button>
            </div>
          )}
        </div>

        {/* Stats Metrics Row */}
        <div className="ann-stats-grid">
          <div className="ann-stat-card">
            <span className="ann-stat-card__label">Total Updates</span>
            <div className="ann-stat-card__value">
              <Megaphone size={18} style={{ color: 'var(--accent)' }} />
              {totalCount}
            </div>
            <span className="ann-stat-card__sub">Broadcast feed items</span>
          </div>

          <div className="ann-stat-card">
            <span className="ann-stat-card__label">Unread</span>
            <div className="ann-stat-card__value" style={{ color: unreadCount > 0 ? 'var(--accent)' : 'var(--text-primary)' }}>
              <Bell size={18} style={{ color: unreadCount > 0 ? 'var(--accent)' : 'var(--text-tertiary)' }} />
              {unreadCount}
            </div>
            <span className="ann-stat-card__sub">{unreadCount === 0 ? 'All caught up' : 'Require review'}</span>
          </div>

          <div className="ann-stat-card">
            <span className="ann-stat-card__label">Pinned</span>
            <div className="ann-stat-card__value">
              <Pin size={18} style={{ color: '#f59e0b' }} />
              {pinnedCount}
            </div>
            <span className="ann-stat-card__sub">Stuck to top</span>
          </div>

          <div className="ann-stat-card">
            <span className="ann-stat-card__label">Scope</span>
            <div className="ann-stat-card__value">
              <Globe size={18} style={{ color: 'var(--text-tertiary)' }} />
              {orgCount}
            </div>
            <span className="ann-stat-card__sub">Organization-wide</span>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="ann-controls">
          <div className="ann-search-box">
            <Search size={15} className="ann-search-box__icon" />
            <div className="fw"><input
              type="text"
              placeholder="Search announcements by title, content, or author..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            /></div>
            {searchQuery && (
              <button className="ann-search-box__clear" onClick={() => setSearchQuery('')} title="Clear search">
                <X size={14} />
              </button>
            )}
          </div>

          <div className="ann-filter-tabs">
            <button
              className={`ann-filter-btn${activeTab === 'ALL' ? ' ann-filter-btn--active' : ''}`}
              onClick={() => setActiveTab('ALL')}
            >
              All ({totalCount})
            </button>
            <button
              className={`ann-filter-btn${activeTab === 'UNREAD' ? ' ann-filter-btn--active' : ''}`}
              onClick={() => setActiveTab('UNREAD')}
            >
              Unread {unreadCount > 0 && <span className="ann-badge ann-badge--unread">{unreadCount}</span>}
            </button>
            <button
              className={`ann-filter-btn${activeTab === 'PINNED' ? ' ann-filter-btn--active' : ''}`}
              onClick={() => setActiveTab('PINNED')}
            >
              Pinned ({pinnedCount})
            </button>
            <button
              className={`ann-filter-btn${activeTab === 'ORG' ? ' ann-filter-btn--active' : ''}`}
              onClick={() => setActiveTab('ORG')}
            >
              Org-wide
            </button>
          </div>
        </div>

        {/* Asymmetric 2-Column Body */}
        <div className="ann-layout">
          {/* Main Feed Column */}
          <div className="ann-feed-container">
            {isLoading && <AnnouncementCardSkeleton count={4} />}

            {isError && (
              <div style={{ padding: 24, textAlign: 'center', background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--danger)', fontSize: 13 }}>
                Failed to load announcements feed. Please try refreshing.
              </div>
            )}

            {!isLoading && !isError && filteredAnns.length === 0 && (
              <div className="p6-empty" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 8, padding: '40px 20px' }}>
                <div className="p6-empty__icon"><Megaphone size={32} /></div>
                <div className="p6-empty__title">{searchQuery ? 'No matching announcements' : 'No announcements yet'}</div>
                <div className="p6-empty__sub">
                  {searchQuery ? 'Try tweaking your search keywords or active tab filter.' : 'Broadcasts and important team notices will appear here.'}
                </div>
              </div>
            )}

            {/* Pinned Items Group */}
            {pinnedFiltered.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <div className="ann-feed__section-label" style={{ marginBottom: 10 }}>
                  <Pin size={12} style={{ color: '#f59e0b' }} />
                  Pinned Broadcasts ({pinnedFiltered.length})
                </div>
                <div className="ann-feed">
                  {pinnedFiltered.map(ann => (
                    <FeedCard
                      key={ann.id}
                      ann={ann}
                      userId={userId}
                      canPin={canPin}
                      onPin={() => pinMutation.mutate(ann.id)}
                      onClick={() => handleOpenAnnouncement(ann.id)}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Regular Items Group */}
            {regularFiltered.length > 0 && (
              <div>
                {pinnedFiltered.length > 0 && (
                  <div className="ann-feed__section-label" style={{ marginBottom: 10, marginTop: 12 }}>
                    Recent Updates ({regularFiltered.length})
                  </div>
                )}
                <div className="ann-feed">
                  {regularFiltered.map(ann => (
                    <FeedCard
                      key={ann.id}
                      ann={ann}
                      userId={userId}
                      canPin={canPin}
                      onPin={() => pinMutation.mutate(ann.id)}
                      onClick={() => handleOpenAnnouncement(ann.id)}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Rail Sidebar */}
          <div className="ann-sidebar-panel">
            <div className="ann-sidebar-panel__header">
              <span>Feed Controls</span>
              <Sparkles size={13} style={{ color: 'var(--accent)' }} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {unreadCount > 0 && (
                <button
                  onClick={() => markAllReadMutation.mutate()}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    width: '100%',
                    height: 34,
                    fontSize: 12,
                    fontWeight: 600,
                    color: 'var(--accent)',
                    background: 'var(--accent-muted, rgba(37,99,235,0.08))',
                    border: '1px solid var(--accent)',
                    borderRadius: 6,
                    cursor: 'pointer',
                    fontFamily: 'var(--font-sans)',
                  }}
                >
                  <CheckCheck size={14} />
                  Mark all read ({unreadCount})
                </button>
              )}

              {totalCount > 0 && (
                <button
                  onClick={() => setShowClearAllConfirm(true)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    width: '100%',
                    height: 34,
                    fontSize: 12,
                    fontWeight: 500,
                    color: 'var(--danger)',
                    background: 'transparent',
                    border: '1px solid var(--border)',
                    borderRadius: 6,
                    cursor: 'pointer',
                    fontFamily: 'var(--font-sans)',
                  }}
                >
                  <Trash2 size={14} />
                  Clear feed
                </button>
              )}
            </div>

            <div className="ann-sidebar-box">
              <h4>
                <Globe size={13} style={{ color: 'var(--accent)' }} />
                Broadcast Reach
              </h4>
              Announcements posted here reach all team members across departments in real time. Pinned posts remain stickied at the top of the feed until unpinned.
            </div>

            <div className="ann-sidebar-box">
              <h4>
                <Building2 size={13} style={{ color: 'var(--text-tertiary)' }} />
                Department Scopes
              </h4>
              Department leaders can issue announcements specifically targeted to their members or broadcast organization-wide updates.
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={showClearAllConfirm}
        title="Clear Announcements"
        message="Clear all announcements from your view?"
        confirmLabel={clearAllMutation.isPending ? 'Clearing…' : 'Clear All'}
        isPending={clearAllMutation.isPending}
        onConfirm={() => { setShowClearAllConfirm(false); clearAllMutation.mutate(); }}
        onCancel={() => setShowClearAllConfirm(false)}
      />
    </PageShell>
  );
}

function FeedCard({
  ann,
  userId,
  canPin,
  onPin,
  onClick,
}: {
  ann: Announcement;
  userId: string;
  canPin: boolean;
  onPin: () => void;
  onClick: () => void;
}) {
  const unread = !ann.readBy.includes(userId);
  const isOrgWide = !ann.departmentId;

  return (
    <div
      className={`ann-card${ann.isPinned ? ' ann-card--pinned' : ''}${unread ? ' ann-card--unread' : ''}`}
      onClick={onClick}
    >
      <div className="ann-card__inner">
        <div className="ann-card__header">
          <div className="ann-card__author">
            <GAvatar src={ann.author.avatarUrl} name={ann.author.name} size="xs" />
            <div className="ann-card__header-meta">
              <span className="ann-card__author-name">{ann.author.name}</span>
              <span className="ann-card__timestamp">{relativeTime(ann.createdAt)}</span>
            </div>
          </div>

          <div className="ann-card__badges">
            {unread && <span className="ann-badge ann-badge--unread">NEW</span>}
            {ann.isPinned && (
              <span className="ann-badge ann-badge--pinned">
                <Pin size={10} /> PINNED
              </span>
            )}
            <span className={`ann-badge ${isOrgWide ? 'ann-badge--org' : 'ann-badge--dept'}`}>
              {isOrgWide ? <Globe size={10} /> : <Building2 size={10} />}
              {isOrgWide ? 'Org Wide' : 'Department'}
            </span>
          </div>
        </div>

        <div className="ann-card__title">
          <span>{ann.title}</span>
        </div>

        <div className="ann-card__snippet">{stripHtml(ann.body)}</div>

        <div className="ann-card__footer">
          <span className="ann-card__read-link">
            Read announcement <ArrowRight size={12} />
          </span>

          <div className="ann-card__actions" onClick={e => e.stopPropagation()}>
            {canPin && (
              <button
                type="button"
                className={`ann-card__pin-btn${ann.isPinned ? ' ann-card__pin-btn--pinned' : ''}`}
                title={ann.isPinned ? 'Unpin announcement' : 'Pin to top'}
                onClick={onPin}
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

