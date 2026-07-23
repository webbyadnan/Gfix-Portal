import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { useAppMutation } from '../../hooks/useAppMutation';
import { getApiErrorMessage } from '../../lib/apiError';
import { useToast } from '../../components/ui/Toast';
import { ceoTasksApi, type CreateCeoTaskPayload } from '../../api/ceoTasks';
import { ceoProjectsApi } from '../../api/ceoProjects';
import { ceoDepartmentsApi } from '../../api/ceoDepartments';
import { RichTextEditor } from '../../components/ui/RichTextEditor';
import { AITaskGenerator } from '../../components/tasks/AITaskGenerator';
import type { AppliedTaskFields } from '../../lib/ai/taskGenerator';

import { GDatePicker } from '../../components/ui/GDatePicker';
import '../tasks.css';

type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

const PRIORITY_OPTIONS: { value: Priority; label: string }[] = [
  { value: 'LOW',    label: 'Low'    },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH',   label: 'High'   },
  { value: 'URGENT', label: '🔴 Urgent' },
];

const DESCRIPTION_TEMPLATE = `<h3>Overview</h3><p>Briefly describe what this task is about.</p><h3>Objectives</h3><ul><li>Objective 1</li><li>Objective 2</li></ul><h3>Deliverables</h3><ul><li>Expected output or file</li></ul><h3>Notes</h3><p>Any additional context, deadlines, or references.</p>`;

export default function CeoTaskCreate() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();

  const [title,        setTitle]        = useState('');
  const [description,  setDescription]  = useState('');
  const [dueDate,      setDueDate]      = useState('');
  const [dueTime,      setDueTime]      = useState('');
  const [priority,     setPriority]     = useState<Priority>('MEDIUM');
  const [assigneeId,   setAssigneeId]   = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [saveError,    setSaveError]    = useState('');
  const [generating,   setGenerating]   = useState(false);

  // Apply AI-generated fields onto the form (never auto-saves).
  const handleAiApply = (fields: AppliedTaskFields) => {
    setTitle(fields.title);
    setPriority(fields.priority as Priority);
    setDescription(fields.descriptionHtml);
    setDueDate(fields.dueDate);
  };
  // "Clear & manual" — wipe all AI-filled fields so the user can start manually.
  const handleAiClear = () => { setTitle(''); setDescription(''); setPriority('MEDIUM'); setDueDate(''); setDueTime(''); };

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setDueDate('');
    setDueTime('');
    setPriority('MEDIUM');
    setAssigneeId('');
    setDepartmentId('');
    setSaveError('');
  };

  const { data: users, isLoading: loadingUsers } = useQuery({
    queryKey: ['ceo', 'users', 'all'],
    queryFn: ceoProjectsApi.getAllUsers,
    staleTime: 60_000,
  });

  const { data: departments } = useQuery({
    queryKey: ['ceo', 'departments'],
    queryFn: ceoDepartmentsApi.getDepartments,
    staleTime: 60_000,
  });

  const activeUsers = users ?? [];

  const createMutation = useAppMutation({
    mutationFn: (payload: CreateCeoTaskPayload) => ceoTasksApi.createTask(payload),
    successMessage: (newTask) => {
      const name = newTask.assignee?.name ?? activeUsers.find((u) => u.id === newTask.assigneeId)?.name;
      return name ? `Task assigned to ${name} successfully!` : 'Task created successfully!';
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ceo', 'tasks'] });
    },
    showErrorToast: false,
    onError: (err: unknown) => {
      const msg = getApiErrorMessage(err, 'Failed to create task.');
      toast.error(msg);
    },
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError('');
    if (!title.trim()) {
      setSaveError('Title is required.');
      toast.error('Title is required.');
      return;
    }
    if (!dueDate) {
      setSaveError('Due date is required.');
      toast.error('Due date is required.');
      return;
    }
    if (priority === 'URGENT' && !dueTime) {
      setSaveError('Time is required for urgent tasks.');
      toast.error('Time is required for urgent tasks.');
      return;
    }

    // Urgent tasks carry an exact due time; convert local date+time to an
    // absolute timestamp so it's stored/displayed correctly across timezones.
    const finalDueDate = (priority === 'URGENT' && dueTime)
      ? new Date(`${dueDate}T${dueTime}`).toISOString()
      : dueDate;

    // Fire and navigate immediately — no waiting on the API.
    createMutation.mutate({
      title: title.trim(),
      description: description.trim() || undefined,
      dueDate: finalDueDate,
      points: 10,
      priority,
      assigneeId: assigneeId || undefined,
      departmentId: departmentId || undefined,
    });
    resetForm();
    navigate('/ceo/tasks');
  };

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Create Task" />
        <main className="page-area">
          <div className="task-detail">
            {/* Back */}
            <Link to="/ceo/tasks" className="task-detail__back">
              <ArrowLeft size={14} /> Cancel and go back
            </Link>

            {/* Header */}
            <div>
              <h1 className="tasks-page__title">New Task</h1>
              <p style={{ fontSize: 13, color: 'var(--text-tertiary)', marginTop: 4 }}>
                Assign a task to anyone across the organization.
              </p>
            </div>

            {/* Form */}
            <form onSubmit={handleCreate}>
              <div className="task-create-form">
                <AITaskGenerator
                  assigneeId={assigneeId}
                  current={{ title, description, priority, dueDate }}
                  onGeneratingChange={setGenerating}
                  onApply={handleAiApply}
                  onClear={handleAiClear}
                  disabled={createMutation.isPending}
                />

                <div>
                  <label className="task-create-form__label" htmlFor="task-title">Title</label>
                  <input
                    id="task-title"
                    type="text"
                    dir="auto"
                    placeholder="Task title (or generate it above)"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                    <label className="task-create-form__label" style={{ marginBottom: 0 }}>Description</label>
                    <button
                      type="button"
                      onClick={() => setDescription(DESCRIPTION_TEMPLATE)}
                      style={{
                        fontSize: 11, fontWeight: 600, letterSpacing: '0.04em',
                        color: 'var(--accent)', background: 'transparent',
                        border: '1px solid var(--accent)', borderRadius: 'var(--radius-sm)',
                        padding: '3px 8px', cursor: 'pointer',
                      }}
                    >
                      Use template
                    </button>
                  </div>
                  {generating ? (
                    <div className="ai-field-skeleton">
                      <div className="ai-field-skeleton__bar" style={{ width: '90%' }} />
                      <div className="ai-field-skeleton__bar" style={{ width: '78%' }} />
                      <div className="ai-field-skeleton__bar" style={{ width: '85%' }} />
                      <div className="ai-field-skeleton__bar" style={{ width: '55%' }} />
                    </div>
                  ) : (
                    <RichTextEditor
                      content={description}
                      onChange={setDescription}
                      placeholder="Optional details about this task — or click 'Use template'"
                      disabled={createMutation.isPending}
                    />
                  )}
                </div>

                <div className="task-create-form__row">
                  <div>
                    <label className="task-create-form__label" htmlFor="task-priority">Priority</label>
                    <select
                      id="task-priority"
                      name="task-priority"
                      autoComplete="off"
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as Priority)}
                    >
                      {PRIORITY_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="task-create-form__label" htmlFor="task-dept">Department</label>
                    <select
                      id="task-dept"
                      value={departmentId}
                      onChange={(e) => setDepartmentId(e.target.value)}
                    >
                      <option value="">— Optional —</option>
                      {departments?.map((d) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="task-create-form__row" style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <GDatePicker
                      id="task-due"
                      label="Due Date"
                      value={dueDate}
                      onChange={setDueDate}
                      required={true}
                    />
                  </div>
                  {priority === 'URGENT' && (
                    <div style={{ width: 150, flexShrink: 0 }}>
                      <label htmlFor="task-due-time" className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider mb-1 block">
                        Time <span className="text-red-400">*</span>
                      </label>
                      <input
                        id="task-due-time"
                        type="time"
                        value={dueTime}
                        onChange={(e) => setDueTime(e.target.value)}
                        style={{ height: 40, width: '100%', padding: '0 10px', background: 'var(--bg-base)', border: '1px solid var(--border)', borderRadius: '0.5rem', color: 'var(--text-primary)', fontSize: 13, fontFamily: 'var(--font-sans)', outline: 'none' }}
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="task-create-form__label" htmlFor="task-assignee">Assignee</label>
                  <select
                    id="task-assignee"
                    name="task-assignee"
                    autoComplete="off"
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                    disabled={loadingUsers}
                  >
                    <option value="">Unassigned</option>
                    {activeUsers
                      .filter(u => u.name && u.name.trim())
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({u.role}{u.department ? ` – ${u.department.name}` : ''})
                        </option>
                      ))}
                  </select>
                </div>

                {saveError && <p className="task-create-form__error">{saveError}</p>}

                <div className="task-create-form__footer">
                  <button
                    type="button"
                    className="tasks-btn tasks-btn--ghost"
                    style={{ width: 'auto' }}
                    onClick={() => navigate('/ceo/tasks')}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="tasks-btn tasks-btn--primary"
                    style={{ width: 'auto' }}
                    disabled={createMutation.isPending}
                  >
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
