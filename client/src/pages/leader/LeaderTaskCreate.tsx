import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { useAppMutation } from '../../hooks/useAppMutation';
import { getApiErrorMessage } from '../../lib/apiError';
import { useToast } from '../../components/ui/Toast';
import { leaderTaskDetailApi, type CreateTaskPayload, type Priority } from '../../api/leaderTaskDetail';
import { leaderTeamApi } from '../../api/leaderTeam';
import { RichTextEditor } from '../../components/ui/RichTextEditor';
import { GSpinner } from '../../components/ui/GSpinner';
import '../tasks.css';

const PRIORITY_OPTIONS: { value: Priority; label: string }[] = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
];

export default function LeaderTaskCreate() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();

  const [title,       setTitle]       = useState('');
  const [description, setDescription] = useState('');
  const [dueDate,     setDueDate]     = useState('');
  const [points,      setPoints]      = useState<number | ''>('');
  const [priority,    setPriority]    = useState<Priority>('MEDIUM');
  const [assigneeId,  setAssigneeId]  = useState('');
  const [saveError,   setSaveError]   = useState('');

  const resetForm = () => { setTitle(''); setDescription(''); setDueDate(''); setPoints(''); setPriority('MEDIUM'); setAssigneeId(''); setSaveError(''); };

  const { data: members } = useQuery({
    queryKey: ['leader', 'team', 'members'],
    queryFn: leaderTeamApi.getMembers,
    staleTime: 60_000,
  });

  const assignableMembers = (members ?? []).filter((m) => !m.isPending);

  const createMutation = useAppMutation({
    mutationFn: (payload: CreateTaskPayload) => leaderTaskDetailApi.createTask(payload),
    successMessage: (newTask) => {
      const name = newTask.assignee?.name ?? assignableMembers.find((m) => m.id === newTask.assigneeId)?.name;
      return name ? `Task assigned to ${name} successfully!` : 'Task created successfully!';
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['leader', 'tasks'] }); resetForm(); },
    showErrorToast: false,
    onError: (err: unknown) => { const msg = getApiErrorMessage(err, 'Failed to create task.'); setSaveError(msg); toast.error(msg); },
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError('');
    if (!title.trim()) { setSaveError('Title is required.'); toast.error('Title is required.'); return; }
    if (!dueDate) { setSaveError('Due date is required.'); toast.error('Due date is required.'); return; }
    if (points === '' || Number(points) <= 0) { setSaveError('Points must be greater than 0.'); toast.error('Points must be greater than 0.'); return; }
    createMutation.mutate({
      title: title.trim(), description: description.trim() || undefined,
      dueDate, points: Number(points), priority,
      assigneeId: assigneeId || undefined,
    });
  };

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Create Task" />
        <main className="page-area">
          <div className="task-detail">
            {/* Back */}
            <Link to="/leader/tasks" className="task-detail__back">
              <ArrowLeft size={14} /> Cancel and go back
            </Link>

            {/* Header */}
            <div>
              <h1 className="tasks-page__title">New Task</h1>
              <p style={{ fontSize: 13, color: 'var(--text-tertiary)', marginTop: 4 }}>Tasks start at "To Do" automatically.</p>
            </div>

            {/* Form */}
            <form onSubmit={handleCreate}>
              <div className="task-create-form">

                <div>
                  <label className="task-create-form__label" htmlFor="task-title">Title</label>
                  <input id="task-title" type="text" placeholder="Task title" value={title} onChange={(e) => setTitle(e.target.value)} required />
                </div>

                <div>
                  <label className="task-create-form__label">Description</label>
                  <RichTextEditor content={description} onChange={setDescription} placeholder="Optional details about this task" disabled={createMutation.isPending} />
                </div>

                <div>
                  <label className="task-create-form__label" htmlFor="task-priority">Priority</label>
                  <select id="task-priority" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
                    {PRIORITY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>

                <div className="task-create-form__row">
                  <div>
                    <label className="task-create-form__label" htmlFor="task-due">Due Date</label>
                    <input id="task-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
                  </div>
                  <div>
                    <label className="task-create-form__label" htmlFor="task-points">Points</label>
                    <input id="task-points" type="number" min={1} placeholder="e.g. 50" value={points} onChange={(e) => setPoints(e.target.value === '' ? '' : Number(e.target.value))} required />
                  </div>
                </div>

                <div>
                  <label className="task-create-form__label" htmlFor="task-assignee">Assignee</label>
                  <select id="task-assignee" value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
                    <option value="">— Unassigned —</option>
                    {assignableMembers.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </div>

                {saveError && <p className="task-create-form__error">{saveError}</p>}

                <div className="task-create-form__footer">
                  <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto' }} onClick={() => navigate('/leader/tasks')}>Cancel</button>
                  <button type="submit" className="tasks-btn tasks-btn--primary" style={{ width: 'auto' }} disabled={createMutation.isPending}>
                    {createMutation.isPending ? <GSpinner size="sm" color="var(--bg-base)" /> : null}
                    {createMutation.isPending ? 'Creating…' : 'Create Task'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </main>
      </div>
    </div>
  );
}
