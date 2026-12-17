import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Pin, PinOff, Trash2, Globe, Building2, Share2, Check } from 'lucide-react';
import DOMPurify from 'dompurify';
import Modal from '../../components/ui/Modal';
import { announcementsApi } from '../../api/announcements';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../components/ui/Toast';
import { GAvatar } from '../../components/ui/GAvatar';
import { UISound } from '../../lib/animatedUi';
import { AnnouncementDetailSkeleton } from '../../components/ui/Skeleton';
import { useClearEntityNotifications } from '../../hooks/useClearEntityNotifications';
import PageShell from '../../components/layout/PageShell';
import '../tasks.css';
import '../phase6.css';

function formatFullDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function AnnouncementDetail() {
  const { id } = useParams<{ id: string }>();
  // Opening the page counts as reading anything it was announced by.
  useClearEntityNotifications(id);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const listPath = pathname.split('/').slice(0, -1).join('/');
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [showDelete, setShowDelete] = useState(false);
  const [copied, setCopied] = useState(false);

  const { data: ann, isLoading, error } = useQuery({
    queryKey: ['announcements', 'detail', id],
    queryFn: () => announcementsApi.getById(id!),
    enabled: !!id,
    retry: false,
  });

  useEffect(() => {
    if (ann && user) {
      qc.invalidateQueries({ queryKey: ['announcements'] });
    }
  }, [ann?.id, user?.id, qc]);

  const status = (error as any)?.response?.status;
  const errMsg = error
    ? status === 403
      ? "You don't have access to this announcement."
      : status === 404
      ? 'Announcement not found.'
      : 'Failed to load announcement.'
    : '';

  const canPin = !!(user?.role === 'CEO' || user?.role === 'MD' || user?.isOM);
  const canDelete = user?.role === 'CEO' || user?.role === 'MD';

  const pinMutation = useMutation({
    mutationFn: announcementsApi.togglePin,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['announcements'] });
      toast.success('Pin status updated.');
    },
    onError: () => toast.error('Failed to update pin.'),
  });

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    UISound.copy();
    setCopied(true);
    toast.success('Link copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  const isOrgWide = ann ? !ann.departmentId : true;

  return (
    <PageShell title={ann?.title ?? 'Announcement Detail'}>
      <div className="ann-detail-container">
        {/* Header Bar */}
        <div className="ann-detail__header-bar">
          <Link to={listPath} className="ann-detail__back">
            <ArrowLeft size={14} /> Back to announcements
          </Link>

          {ann && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="tasks-btn tasks-btn--ghost"
                style={{ width: 'auto', height: 32, fontSize: 12 }}
                onClick={handleCopyLink}
              >
                {copied ? <Check size={13} style={{ color: 'var(--accent)' }} /> : <Share2 size={13} />}
                {copied ? 'Copied!' : 'Share'}
              </button>

              {canPin && (
                <button
                  type="button"
                  className="tasks-btn tasks-btn--ghost"
                  style={{
                    width: 'auto',
                    height: 32,
                    fontSize: 12,
                    color: ann.isPinned ? 'var(--accent)' : 'var(--text-tertiary)',
                  }}
                  onClick={() => pinMutation.mutate(id!)}
                >
                  {ann.isPinned ? (
                    <>
                      <PinOff size={13} /> Unpin
                    </>
                  ) : (
                    <>
                      <Pin size={13} /> Pin
                    </>
                  )}
                </button>
              )}

              {canDelete && (
                <button
                  type="button"
                  className="tasks-btn tasks-btn--ghost"
                  style={{ width: 'auto', height: 32, fontSize: 12, color: 'var(--danger)' }}
                  onClick={() => setShowDelete(true)}
                >
                  <Trash2 size={13} /> Delete
                </button>
              )}
            </div>
          )}
        </div>

        {isLoading && <AnnouncementDetailSkeleton />}

        {errMsg && (
          <div className="p6-empty" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 8 }}>
            <div className="p6-empty__icon" style={{ fontSize: 36 }}>
              {errMsg.includes('access') ? '🔒' : '❓'}
            </div>
            <div className="p6-empty__title">Unavailable</div>
            <div className="p6-empty__sub">{errMsg}</div>
          </div>
        )}

        {ann && !isLoading && (
          <div className="ann-detail-card">
            {/* Title & Badges */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {ann.isPinned && (
                  <span className="ann-badge ann-badge--pinned">
                    <Pin size={10} /> PINNED ANNOUNCEMENT
                  </span>
                )}
                <span className={`ann-badge ${isOrgWide ? 'ann-badge--org' : 'ann-badge--dept'}`}>
                  {isOrgWide ? <Globe size={10} /> : <Building2 size={10} />}
                  {isOrgWide ? 'Entire Organisation' : 'Department Specific'}
                </span>
              </div>

              <h1 className="ann-detail__title">{ann.title}</h1>
            </div>

            {/* Author Box */}
            <div className="ann-detail__author-card">
              <div className="ann-detail__author-left">
                <GAvatar src={ann.author.avatarUrl} name={ann.author.name} size="sm" />
                <div className="ann-detail__author-info">
                  <span className="ann-detail__author-name">{ann.author.name}</span>
                  <span className="ann-detail__timestamp">Published {formatFullDate(ann.createdAt)}</span>
                </div>
              </div>

              {ann.readBy && ann.readBy.length > 0 && (
                <div style={{ fontSize: 11, color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
                  Read by {ann.readBy.length} {ann.readBy.length === 1 ? 'member' : 'members'}
                </div>
              )}
            </div>

            {/* Body */}
            <div className="ann-detail__body" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(ann.body) }} />
          </div>
        )}
      </div>

      <Modal isOpen={showDelete} onClose={() => setShowDelete(false)} title="Delete Announcement">
        <p style={{ fontSize: 14, color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)' }}>
          Are you sure you want to delete this announcement? This action cannot be undone.
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
          <button className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} onClick={() => setShowDelete(false)}>
            Cancel
          </button>
          <button
            className="tasks-btn tasks-btn--ghost"
            style={{ width: 'auto', color: 'var(--danger)', borderColor: 'var(--danger)' }}
            onClick={async () => {
              try {
                await announcementsApi.delete(id!);
                toast.success('Announcement deleted.');
                navigate(listPath);
              } catch {
                toast.error('Failed to delete announcement.');
              }
            }}
          >
            Delete
          </button>
        </div>
      </Modal>
    </PageShell>
  );
}

