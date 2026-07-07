import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { useAppMutation } from '../../hooks/useAppMutation';
import { useToast } from '../../components/ui/Toast';
import { announcementsApi } from '../../api/announcements';
import { ceoDepartmentsApi } from '../../api/ceoDepartments';
import { RichTextEditor } from '../../components/ui/RichTextEditor';
import '../phase6.css';
import '../tasks.css';

export default function CeoAnnouncementCreate() {
  const navigate = useNavigate();
  const toast = useToast();
  const [title, setTitle]           = useState('');
  const [body, setBody]             = useState('');
  const [pinned, setPinned]         = useState(false);
  const [audience, setAudience]     = useState<'ORG' | 'DEPARTMENT'>('ORG');
  const [departmentId, setDeptId]   = useState('');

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
    if (!title.trim() || !body.trim()) { toast.error('Title and body are required.'); return; }
    if (audience === 'DEPARTMENT' && !departmentId) { toast.error('Please select a department.'); return; }
    mutate({ title, body, pinned, audience, departmentId: audience === 'DEPARTMENT' ? departmentId : undefined });
  };

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Post Announcement" />
        <main className="page-area">
          <div className="p6-page" style={{ maxWidth: 720 }}>
            <div className="p6-header">
              <div className="p6-header__left">
                <button className="ann-detail__back" onClick={() => navigate('/ceo/announcements')} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>
                  <ArrowLeft size={13} /> Back to announcements
                </button>
                <h1 style={{ marginTop: 8 }}>Post Announcement</h1>
                <p>Broadcast an update to the organisation or a department.</p>
              </div>
            </div>

            <div className="p6-create-form">
              {error != null && (
                <div className="p6-create-form__error">{(error as any)?.response?.data?.message ?? 'Failed to post.'}</div>
              )}

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                <label>
                  Title <span style={{ color: 'var(--danger)' }}>*</span>
                  <input id="ann-title" type="text" required placeholder="e.g. Q3 All-Hands Recap" value={title} onChange={e => setTitle(e.target.value)} />
                </label>

                {/* Audience */}
                <label>
                  Audience
                  <select value={audience} onChange={e => { setAudience(e.target.value as any); setDeptId(''); }}>
                    <option value="ORG">Entire Organisation</option>
                    <option value="DEPARTMENT">Specific Department</option>
                  </select>
                </label>

                {audience === 'DEPARTMENT' && (
                  <label>
                    Department <span style={{ color: 'var(--danger)' }}>*</span>
                    <select value={departmentId} onChange={e => setDeptId(e.target.value)}>
                      <option value="">Select a department…</option>
                      {departments?.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </label>
                )}

                <label>
                  Body <span style={{ color: 'var(--danger)' }}>*</span>
                  <RichTextEditor content={body} onChange={setBody} placeholder="Write the announcement message here…" disabled={isPending} />
                </label>

                <label className="p6-create-form__checkbox">
                  <input type="checkbox" id="pinned" checked={pinned} onChange={e => setPinned(e.target.checked)} />
                  Pin this announcement (sticks to the top)
                </label>

                <div className="p6-create-form__footer">
                  <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} onClick={() => navigate('/ceo/announcements')}>Cancel</button>
                  <button type="submit" className="tasks-btn tasks-btn--primary" style={{ width: 'auto' }}
                    disabled={isPending || !title.trim() || !body.trim() || (audience === 'DEPARTMENT' && !departmentId)}>
                    {isPending ? 'Posting…' : 'Post Announcement'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
