import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Globe, Building2, Pin, Eye, Edit3 } from 'lucide-react';
import DOMPurify from 'dompurify';
import { useAppMutation } from '../../hooks/useAppMutation';
import { useToast } from '../../components/ui/Toast';
import { announcementsApi } from '../../api/announcements';
import { ceoDepartmentsApi } from '../../api/ceoDepartments';
import { RichTextEditor } from '../../components/ui/RichTextEditor';
import { useAuth } from '../../hooks/useAuth';
import { GAvatar } from '../../components/ui/GAvatar';
import PageShell from '../../components/layout/PageShell';
import '../phase6.css';
import '../tasks.css';

export default function CeoAnnouncementCreate() {
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [pinned, setPinned] = useState(false);
  const [audience, setAudience] = useState<'ORG' | 'DEPARTMENT'>('ORG');
  const [departmentId, setDeptId] = useState('');
  const [activeTab, setActiveTab] = useState<'EDIT' | 'PREVIEW'>('EDIT');

  const { data: departments } = useQuery({
    queryKey: ['ceo', 'departments'],
    queryFn: ceoDepartmentsApi.getDepartments,
  });

  const { mutate, isPending, error } = useAppMutation({
    mutationFn: announcementsApi.create,
    successMessage: 'Announcement published!',
    onSuccess: (data) => navigate(`/ceo/announcements/${data.id}`),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      toast.error('Title and body are required.');
      return;
    }
    if (audience === 'DEPARTMENT' && !departmentId) {
      toast.error('Please select a department.');
      return;
    }
    mutate({
      title,
      body,
      pinned,
      audience,
      departmentId: audience === 'DEPARTMENT' ? departmentId : undefined,
    });
  };

  const selectedDept = departments?.find(d => d.id === departmentId);

  return (
    <PageShell title="Post Announcement">
      <div className="p6-page" style={{ maxWidth: 780 }}>
        {/* Header */}
        <div className="p6-header">
          <div className="p6-header__left">
            <button
              className="ann-detail__back"
              onClick={() => navigate('/ceo/announcements')}
            >
              <ArrowLeft size={13} /> Back to announcements
            </button>
            <h1 style={{ marginTop: 10 }}>Post Announcement</h1>
            <p>Broadcast an update to the entire organisation or a specific department</p>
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
            {error != null && (
              <div className="p6-create-form__error">
                {(error as any)?.response?.data?.message ?? 'Failed to post announcement.'}
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              {/* Title */}
              <label>
                Title <span style={{ color: 'var(--danger)' }}>*</span>
                <div className="fw">
                  <input
                    id="ann-title"
                    type="text"
                    required
                    placeholder="e.g. Q3 All-Hands Recap & Department Goals"
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                  />
                </div>
              </label>

              {/* Target Audience Options Cards */}
              <label>
                Target Audience <span style={{ color: 'var(--danger)' }}>*</span>
                <div className="ann-audience-options">
                  <div
                    className={`ann-audience-card${audience === 'ORG' ? ' ann-audience-card--selected' : ''}`}
                    onClick={() => { setAudience('ORG'); setDeptId(''); }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Globe size={15} style={{ color: audience === 'ORG' ? 'var(--accent)' : 'var(--text-tertiary)' }} />
                      <span className="ann-audience-card__title">Entire Organisation</span>
                    </div>
                    <span className="ann-audience-card__desc">Visible to all employees across every department</span>
                  </div>

                  <div
                    className={`ann-audience-card${audience === 'DEPARTMENT' ? ' ann-audience-card--selected' : ''}`}
                    onClick={() => setAudience('DEPARTMENT')}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Building2 size={15} style={{ color: audience === 'DEPARTMENT' ? '#c084fc' : 'var(--text-tertiary)' }} />
                      <span className="ann-audience-card__title">Specific Department</span>
                    </div>
                    <span className="ann-audience-card__desc">Targeted specifically to one department team</span>
                  </div>
                </div>
              </label>

              {audience === 'DEPARTMENT' && (
                <label>
                  Department <span style={{ color: 'var(--danger)' }}>*</span>
                  <div className="fw">
                    <select data-dropdown value={departmentId} onChange={e => setDeptId(e.target.value)} required>
                      <option value="">Select a department…</option>
                      {departments?.map(d => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </label>
              )}

              {/* Body */}
              <label>
                Body Content <span style={{ color: 'var(--danger)' }}>*</span>
                <RichTextEditor
                  content={body}
                  onChange={setBody}
                  placeholder="Write your broadcast announcement message here…"
                  disabled={isPending}
                />
              </label>

              {/* Pin Switch */}
              <label className="p6-create-form__checkbox" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input
                  type="checkbox"
                  id="pinned"
                  checked={pinned}
                  onChange={e => setPinned(e.target.checked)}
                />
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Pin size={14} style={{ color: pinned ? '#f59e0b' : 'var(--text-tertiary)' }} />
                  Pin this announcement to stick it to the top of the feed
                </span>
              </label>

              {/* Action Buttons */}
              <div className="p6-create-form__footer">
                <button
                  type="button"
                  className="tasks-btn tasks-btn--ghost"
                  style={{ width: 'auto' }}
                  onClick={() => navigate('/ceo/announcements')}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="tasks-btn tasks-btn--primary"
                  style={{ width: 'auto', padding: '0 20px' }}
                  disabled={
                    isPending ||
                    !title.trim() ||
                    !body.trim() ||
                    (audience === 'DEPARTMENT' && !departmentId)
                  }
                >
                  {isPending ? 'Posting…' : 'Publish Announcement'}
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
              <span className={`ann-badge ${audience === 'ORG' ? 'ann-badge--org' : 'ann-badge--dept'}`}>
                {audience === 'ORG' ? <Globe size={10} /> : <Building2 size={10} />}
                {audience === 'ORG' ? 'Entire Organisation' : selectedDept?.name ?? 'Department'}
              </span>
            </div>

            <h1 className="ann-detail__title">{title || 'Untitled Announcement'}</h1>

            <div className="ann-detail__author-card">
              <div className="ann-detail__author-left">
                <GAvatar src={user?.avatarUrl} name={user?.name ?? 'You'} size="sm" />
                <div className="ann-detail__author-info">
                  <span className="ann-detail__author-name">{user?.name ?? 'Current User'}</span>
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
                disabled={
                  isPending ||
                  !title.trim() ||
                  !body.trim() ||
                  (audience === 'DEPARTMENT' && !departmentId)
                }
              >
                {isPending ? 'Posting…' : 'Publish Announcement'}
              </button>
            </div>
          </div>
        )}
      </div>
    </PageShell>
  );
}

