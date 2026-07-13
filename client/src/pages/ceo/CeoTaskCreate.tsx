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
import { GSpinner } from '../../components/ui/GSpinner';
import { GDatePicker } from '../../components/ui/GDatePicker';
import '../tasks.css';

type Priority = 'LOW' | 'MEDIUM' | 'HIGH';

const PRIORITY_OPTIONS: { value: Priority; label: string }[] = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
];

export default function CeoTaskCreate() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();

  const [title,        setTitle]        = useState('');
  const [description,  setDescription]  = useState('');
  const [dueDate,      setDueDate]      = useState('');
  const [priority,     setPriority]     = useState<Priority>('MEDIUM');
  const [assigneeId,   setAssigneeId]   = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [saveError,    setSaveError]    = useState('');

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setDueDate('');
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
      resetForm();
      navigate('/ceo/tasks');
    },
    showErrorToast: false,
    onError: (err: unknown) => {
      const msg = getApiErrorMessage(err, 'Failed to create task.');
      setSaveError(msg);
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

    createMutation.mutate({
      title: title.trim(),
      description: description.trim() || undefined,
      dueDate,
      points: 10,
      priority,
      assigneeId: assigneeId || undefined,
      departmentId: departmentId || undefined,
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
                <div>
                  <label className="task-create-form__label" htmlFor="task-title">Title</label>
                  <input
                    id="task-title"
                    type="text"
                    placeholder="Task title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label className="task-create-form__label">Description</label>
                  <RichTextEditor
                    content={description}
                    onChange={setDescription}
                    placeholder="Optional details about this task"
                    disabled={createMutation.isPending}
                  />
                </div>

                <div className="task-create-form__row">
                  <div>
                    <label className="task-create-form__label" htmlFor="task-priority">Priority</label>
                    <select
                      id="task-priority"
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

                <div className="task-create-form__row">
                  <div className="w-full">
                    <GDatePicker
                      id="task-due"
                      label="Due Date"
                      value={dueDate}
                      onChange={setDueDate}
                      required={true}
                    />
                  </div>
                </div>

                <div>
                  <label className="task-create-form__label" htmlFor="task-assignee">Assignee</label>
                  <select
                    id="task-assignee"
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                    disabled={loadingUsers}
                  >
                    <option value="">— Unassigned —</option>
                    {activeUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.role}{u.department ? ` - ${u.department.name}` : ''})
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
