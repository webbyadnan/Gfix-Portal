import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Pin, PinOff, Trash2 } from 'lucide-react';
import DOMPurify from 'dompurify';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import Modal from '../../components/ui/Modal';
import { announcementsApi } from '../../api/announcements';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../components/ui/Toast';
import { GAvatar } from '../../components/ui/GAvatar';
import { AnnouncementDetailSkeleton } from '../../components/ui/Skeleton';
import '../tasks.css';
import '../phase6.css';

function formatFullDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export default function AnnouncementDetail() {
  const { id } = useParams<{ id: string }>();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const listPath = pathname.split('/').slice(0, -1).join('/');
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [showDelete, setShowDelete] = useState(false);

  const { data: ann, isLoading, error } = useQuery({
    queryKey: ['announcements', 'detail', id],
    queryFn: () => announcementsApi.getById(id!),
    enabled: !!id,
    retry: false,
  });

  const status = (error as any)?.response?.status;
  const errMsg = error ? (status === 403 ? "You don't have access to this announcement." : status === 404 ? "Announcement not found." : "Failed to load.") : '';

  const canPin = !!(user?.role === 'CEO' || user?.role === 'MD' || user?.isOM);
  const canDelete = user?.role === 'CEO' || user?.role === 'MD';

  const pinMutation = useMutation({
    mutationFn: announcementsApi.togglePin,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['announcements'] });
    },
    onError: () => toast.error('Failed to update pin.'),
  });

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Announcement" />
        <main className="page-area">
          <div className="ann-detail">
            {/* Back + Actions */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Link to={listPath} className="ann-detail__back"><ArrowLeft size={13} /> Back to announcements</Link>
              {ann && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {canPin && (
                    <button
                      className="tasks-btn tasks-btn--ghost"
                      style={{ width: 'auto', height: 30, fontSize: 12, color: ann.isPinned ? 'var(--accent)' : 'var(--text-tertiary)' }}
                      onClick={() => pinMutation.mutate(id!)}
                    >
                      {ann.isPinned ? <><PinOff size={13} /> Unpin</> : <><Pin size={13} /> Pin</>}
                    </button>
                  )}
                  {canDelete && (
                    <button className="tasks-btn tasks-btn--ghost" style={{ width: 'auto', height: 30, fontSize: 12, color: 'var(--danger)' }} onClick={() => setShowDelete(true)}>
                      <Trash2 size={13} /> Delete
                    </button>
                  )}
                </div>
              )}
            </div>

            {isLoading && <AnnouncementDetailSkeleton />}
            {errMsg && (
              <div className="p6-empty">
                <div className="p6-empty__icon" style={{ fontSize: 36 }}>{errMsg.includes('access') ? '🔒' : '❓'}</div>
                <div className="p6-empty__title">Unavailable</div>
                <div className="p6-empty__sub">{errMsg}</div>
              </div>
            )}

            {ann && !isLoading && (
              <>
                <h1 className="ann-detail__title">
                  {ann.isPinned && <Pin size={18} style={{ color: 'var(--accent)', display: 'inline', marginRight: 8 }} />}
                  {ann.title}
                </h1>
                <div className="ann-detail__author-row">
                  <GAvatar src={ann.author.avatarUrl} name={ann.author.name} size="sm" />
                  <span style={{ fontWeight: 600 }}>{ann.author.name}</span>
                  <span style={{ color: 'var(--text-tertiary)' }}>·</span>
                  <span style={{ color: 'var(--text-tertiary)', fontSize: 12 }}>{formatFullDate(ann.createdAt)}</span>
                </div>
                <div className="ann-detail__divider" />
                <div className="ann-detail__body" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(ann.body) }} />
              </>
            )}
          </div>

          <Modal isOpen={showDelete} onClose={() => setShowDelete(false)} title="Delete Announcement">
            <p style={{ fontSize: 14, color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)' }}>Delete this announcement? This cannot be undone.</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
              <button className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} onClick={() => setShowDelete(false)}>Cancel</button>
              <button className="tasks-btn tasks-btn--ghost" style={{ width: 'auto', color: 'var(--danger)' }} onClick={async () => {
                try { await announcementsApi.delete(id!); toast.success('Deleted.'); navigate(listPath); }
                catch { toast.error('Failed to delete.'); }
              }}>Delete</button>
            </div>
          </Modal>
        </main>
      </div>
    </div>
  );
}
