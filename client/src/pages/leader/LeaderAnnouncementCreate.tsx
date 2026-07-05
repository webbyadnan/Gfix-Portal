import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { useToast } from '../../components/ui/Toast';
import { announcementsApi } from '../../api/announcements';
import { RichTextEditor } from '../../components/ui/RichTextEditor';
import '../phase6.css';

export default function LeaderAnnouncementCreate() {
  const navigate = useNavigate();
  const toast = useToast();
  const [title, setTitle]   = useState('');
  const [body, setBody]     = useState('');
  const [pinned, setPinned] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError]   = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setSubmitting(true); setError(null);
    try {
      const newAnn = await announcementsApi.create({ title: title.trim(), body: body.trim(), pinned });
      toast.success('Announcement posted!');
      navigate(`/leader/announcements/${newAnn.id}`);
    } catch (err: unknown) {
      const msg = (err as any).response?.data?.message ?? 'Failed to post announcement.';
      setError(msg); toast.error(msg); setSubmitting(false);
    }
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
                <button className="ann-detail__back" onClick={() => navigate('/leader/announcements')} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>
                  <ArrowLeft size={13} /> Back to announcements
                </button>
                <h1 style={{ marginTop: 8 }}>Post Announcement</h1>
                <p>Share an update with your department.</p>
              </div>
            </div>

            <div className="p6-create-form">
              {error && <div className="p6-create-form__error">{error}</div>}

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                <label>
                  Title <span style={{ color: 'var(--danger)' }}>*</span>
                  <input id="ann-title" type="text" required placeholder="e.g. Q3 Goals Update" value={title} onChange={e => setTitle(e.target.value)} />
                </label>

                <label>
                  Body <span style={{ color: 'var(--danger)' }}>*</span>
                  <RichTextEditor content={body} onChange={setBody} placeholder="What do you want to share?" disabled={submitting} />
                </label>

                <label className="p6-create-form__checkbox">
                  <input type="checkbox" id="pinned" checked={pinned} onChange={e => setPinned(e.target.checked)} />
                  Pin this announcement (sticks to the top)
                </label>

                <div className="p6-create-form__footer">
                  <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} onClick={() => navigate('/leader/announcements')}>Cancel</button>
                  <button type="submit" className="tasks-btn tasks-btn--primary" style={{ width: 'auto' }} disabled={submitting || !title.trim() || !body.trim()}>
                    {submitting ? 'Posting…' : 'Post Announcement'}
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
