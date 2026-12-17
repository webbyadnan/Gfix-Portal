import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Edit3, Eye, Pin, Building2 } from 'lucide-react';
import DOMPurify from 'dompurify';
import { useToast } from '../../components/ui/Toast';
import { announcementsApi } from '../../api/announcements';
import { RichTextEditor } from '../../components/ui/RichTextEditor';
import { useAuth } from '../../hooks/useAuth';
import { GAvatar } from '../../components/ui/GAvatar';
import PageShell from '../../components/layout/PageShell';
import '../phase6.css';
import '../tasks.css';

export default function LeaderAnnouncementCreate() {
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [pinned, setPinned] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'EDIT' | 'PREVIEW'>('EDIT');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const newAnn = await announcementsApi.create({ title: title.trim(), body: body.trim(), pinned });
      toast.success('Announcement published!');
      navigate(`/leader/announcements/${newAnn.id}`);
    } catch (err: unknown) {
      const msg = (err as any).response?.data?.message ?? 'Failed to post announcement.';
      setError(msg);
      toast.error(msg);
      setSubmitting(false);
    }
  };

  return (
    <PageShell title="Post Announcement">
      <div className="p6-page" style={{ maxWidth: 780 }}>
        {/* Header */}
        <div className="p6-header">
          <div className="p6-header__left">
            <button
              className="ann-detail__back"
              onClick={() => navigate('/leader/announcements')}
            >
              <ArrowLeft size={13} /> Back to announcements
            </button>
            <h1 style={{ marginTop: 10 }}>Post Department Announcement</h1>
            <p>Share an update or notice with your department team</p>
          </div>
        </div>

        {/* Edit / Preview Tabs */}
        <div className="ann-create-tabs">
          <button
            type="button"
            className={`ann-create-tab${activeTab === 'EDIT' ? ' ann-create-tab--active' : ''}`}
            onClick={() => setActiveTab('EDIT')}
            style={{ display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <Edit3 size={14} /> Compose
          </button>
          <button
            type="button"
            className={`ann-create-tab${activeTab === 'PREVIEW' ? ' ann-create-tab--active' : ''}`}
            onClick={() => setActiveTab('PREVIEW')}
            style={{ display: 'flex', alignItems: 'center', gap: 6 }}
          >
            <Eye size={14} /> Live Preview
          </button>
        </div>

        {activeTab === 'EDIT' ? (
          <div className="p6-create-form">
            {error && <div className="p6-create-form__error">{error}</div>}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <label>
                Title <span style={{ color: 'var(--danger)' }}>*</span>
                <div className="fw">
                  <input
                    id="ann-title"
                    type="text"
                    required
                    placeholder="e.g. Q3 Goals Update & Sprint Schedule"
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                  />
                </div>
              </label>

              <label>
                Body Content <span style={{ color: 'var(--danger)' }}>*</span>
                <RichTextEditor
                  content={body}
                  onChange={setBody}
                  placeholder="What update do you want to share with your team?"
                  disabled={submitting}
                />
              </label>

              <label className="p6-create-form__checkbox" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input
                  type="checkbox"
                  id="pinned"
                  checked={pinned}
                  onChange={e => setPinned(e.target.checked)}
                />
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Pin size={14} style={{ color: pinned ? '#f59e0b' : 'var(--text-tertiary)' }} />
                  Pin this announcement (sticks to top of feed)
                </span>
              </label>

              <div className="p6-create-form__footer">
                <button
                  type="button"
                  className="tasks-btn tasks-btn--ghost"
                  style={{ width: 'auto' }}
                  onClick={() => navigate('/leader/announcements')}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="tasks-btn tasks-btn--primary"
                  style={{ width: 'auto', padding: '0 20px' }}
                  disabled={submitting || !title.trim() || !body.trim()}
                >
                  {submitting ? 'Posting…' : 'Publish Announcement'}
                </button>
              </div>
            </form>
          </div>
        ) : (
          /* Live Preview Mode */
          <div className="ann-detail-card" style={{ background: 'var(--bg-surface)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              {pinned && (
                <span className="ann-badge ann-badge--pinned">
                  <Pin size={10} /> PINNED
                </span>
              )}
              <span className="ann-badge ann-badge--dept">
                <Building2 size={10} /> Department Notice
              </span>
            </div>

            <h1 className="ann-detail__title">{title || 'Untitled Announcement'}</h1>

            <div className="ann-detail__author-card">
              <div className="ann-detail__author-left">
                <GAvatar src={user?.avatarUrl} name={user?.name ?? 'You'} size="sm" />
                <div className="ann-detail__author-info">
                  <span className="ann-detail__author-name">{user?.name ?? 'Department Leader'}</span>
                  <span className="ann-detail__timestamp">Previewing Draft</span>
                </div>
              </div>
            </div>

            <div
              className="ann-detail__body"
              dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(body || '<p><em>No body content entered yet...</em></p>') }}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
              <button
                type="button"
                className="tasks-btn tasks-btn--primary"
                style={{ width: 'auto', padding: '0 20px' }}
                onClick={handleSubmit}
                disabled={submitting || !title.trim() || !body.trim()}
              >
                {submitting ? 'Posting…' : 'Publish Announcement'}
              </button>
            </div>
          </div>
        )}
      </div>
    </PageShell>
  );
}

