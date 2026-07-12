import { useQuery } from '@tanstack/react-query';
import { useNavigate, useLocation } from 'react-router-dom';
import { Megaphone, Pin, Plus } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { announcementsApi, type Announcement } from '../../api/announcements';
import { useAuth } from '../../hooks/useAuth';
import { GSpinner } from '../../components/ui/GSpinner';
import { GAvatar } from '../../components/ui/GAvatar';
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

export default function AnnouncementsList() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user } = useAuth();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['announcements', 'list', 1],
    queryFn: () => announcementsApi.getMyList(1, 50),
    staleTime: 5 * 60_000,
  });

  const canPost = user?.role === 'LEADER' || user?.role === 'CEO' || user?.role === 'MD' || user?.isOM;
  const createPath = (user?.role === 'CEO' || user?.role === 'MD' || user?.isOM) ? '/ceo/announcements/new' : '/leader/announcements/new';

  const pinned  = (data?.data ?? []).filter(a => a.isPinned);
  const regular = (data?.data ?? []).filter(a => !a.isPinned);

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
              {canPost && (
                <button className="tasks-btn tasks-btn--primary" style={{ width: 'auto', height: 34 }} onClick={() => navigate(createPath)}>
                  <Plus size={14} /> Post Announcement
                </button>
              )}
            </div>

            {isLoading && <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}><GSpinner size="md" /></div>}
            {isError   && <div style={{ color: 'var(--danger)', fontSize: 13 }}>Failed to load announcements.</div>}

            {/* Pinned */}
            {pinned.length > 0 && (
              <div>
                <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', marginBottom: 10 }}>Pinned</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {pinned.map(ann => <AnnCard key={ann.id} ann={ann} onClick={() => navigate(`${pathname.replace(/\/$/, '')}/${ann.id}`)} />)}
                </div>
              </div>
            )}

            {/* Regular */}
            {regular.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {regular.map(ann => <AnnCard key={ann.id} ann={ann} onClick={() => navigate(`${pathname.replace(/\/$/, '')}/${ann.id}`)} />)}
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

function AnnCard({ ann, onClick }: { ann: Announcement; onClick: () => void }) {
  return (
    <div className={`ann-card${ann.isPinned ? ' ann-card--pinned' : ''}`} onClick={onClick} role="button" tabIndex={0} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && onClick()}>
      <div className="ann-card__accent" />
      <div className="ann-card__body">
        <div className="ann-card__top">
          <div className="ann-card__title">
            {ann.isPinned && <Pin size={13} style={{ color: 'var(--accent)', flexShrink: 0 }} />}
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 480 }}>{ann.title}</span>
          </div>
          <span className="ann-card__meta">{relativeTime(ann.createdAt)}</span>
        </div>
        <div className="ann-card__snippet">{stripHtml(ann.body)}</div>
        <div className="ann-card__footer">
          <div className="ann-card__author">
            <GAvatar src={ann.author.avatarUrl} name={ann.author.name} size="xs" />
            <span>{ann.author.name}</span>
          </div>
          {ann.isPinned && <span style={{ fontSize: 11, color: 'var(--accent)', fontFamily: 'var(--font-sans)', fontWeight: 600 }}>📌 Pinned</span>}
        </div>
      </div>
    </div>
  );
}
