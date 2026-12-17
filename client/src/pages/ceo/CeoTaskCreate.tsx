import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Paperclip,
  X,
  Loader2,
  CheckCircle2,
  Search,
  Calendar,
  UserCheck,
  Building2,
  AlertTriangle,
  FileText,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppMutation } from '../../hooks/useAppMutation';
import { getApiErrorMessage } from '../../lib/apiError';
import { useToast } from '../../components/ui/Toast';
import { ceoTasksApi, type CreateCeoTaskPayload } from '../../api/ceoTasks';
import { ceoProjectsApi } from '../../api/ceoProjects';
import { ceoDepartmentsApi } from '../../api/ceoDepartments';
import { taskAttachmentsApi } from '../../api/taskAttachments';
import { RichTextEditor } from '../../components/ui/RichTextEditor';
import { AITaskGenerator } from '../../components/tasks/AITaskGenerator';
import type { AppliedTaskFields } from '../../lib/ai/taskGenerator';
import { GDatePicker } from '../../components/ui/GDatePicker';
import { GTimePicker } from '../../components/ui/GTimePicker';
import { GAvatar } from '../../components/ui/GAvatar';
import { TaskWizardStepper } from '../../components/tasks/TaskWizardStepper';
import PageShell from '../../components/layout/PageShell';
import '../tasks.css';

type Priority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

const PRIORITY_OPTIONS: { value: Priority; label: string; color: string }[] = [
  { value: 'LOW', label: 'Low', color: 'text-blue-500 bg-blue-500/10 border-blue-500/20' },
  { value: 'MEDIUM', label: 'Medium', color: 'text-sky-500 bg-sky-500/10 border-sky-500/20' },
  { value: 'HIGH', label: 'High', color: 'text-amber-500 bg-amber-500/10 border-amber-500/20' },
  { value: 'URGENT', label: 'Urgent (🔴 Red Alert)', color: 'text-red-500 bg-red-500/10 border-red-500/20' },
];

const DESCRIPTION_TEMPLATE = `<h3>Overview</h3><p>Briefly describe what this task is about.</p><h3>Objectives</h3><ul><li>Objective 1</li><li>Objective 2</li></ul><h3>Deliverables</h3><ul><li>Expected output or file</li></ul><h3>Notes</h3><p>Any additional context, deadlines, or references.</p>`;

export default function CeoTaskCreate() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const qc = useQueryClient();
  const toast = useToast();

  const [step, setStep] = useState<number>(1);
  const [maxAccessibleStep, setMaxAccessibleStep] = useState<number>(1);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [priority, setPriority] = useState<Priority>('MEDIUM');
  const [assigneeId, setAssigneeId] = useState('');
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [assignmentMode, setAssignmentMode] = useState<'single' | 'multiple'>('single');
  const [departmentId, setDepartmentId] = useState('');
  const [saveError, setSaveError] = useState('');
  const [generating, setGenerating] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [assigneeSearch, setAssigneeSearch] = useState('');
  const [isExpoTask, setIsExpoTask] = useState(searchParams.get('scope') === 'expo');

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

  const activeUsers = departmentId
    ? (users ?? []).filter((u) => u.department?.id === departmentId)
    : (users ?? []);
  const selectedAssignee = activeUsers.find((u) => u.id === assigneeId);
  const selectedAssignees = activeUsers.filter((u) => assigneeIds.includes(u.id));
  const selectedDepartment = departments?.find((d) => d.id === departmentId);

  const filteredUsers = activeUsers.filter(
    (u) =>
      u.name.toLowerCase().includes(assigneeSearch.toLowerCase()) ||
      u.role.toLowerCase().includes(assigneeSearch.toLowerCase())
  );

  const toggleAssignee = (id: string) => {
    setAssigneeIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleAiApply = (fields: AppliedTaskFields) => {
    setTitle(fields.title);
    setPriority(fields.priority as Priority);
    setDescription(fields.descriptionHtml);
    setDueDate(fields.dueDate);
    toast.success('AI task fields applied!');
  };

  const handleAiClear = () => {
    setTitle('');
    setDescription('');
    setPriority('MEDIUM');
    setDueDate('');
    setDueTime('');
  };

  const createMutation = useAppMutation({
    mutationFn: (payload: CreateCeoTaskPayload) => ceoTasksApi.createTask(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ceo', 'tasks'] });
    },
    showErrorToast: false,
    onError: (err: unknown) => {
      const msg = getApiErrorMessage(err, 'Failed to create task.');
      toast.error(msg);
    },
  });

  const goToNextStep = () => {
    setSaveError('');
    if (step === 1) {
      if (!title.trim()) {
        setSaveError('Task title is required.');
        toast.error('Task title is required.');
        return;
      }
      setStep(2);
      setMaxAccessibleStep((prev) => Math.max(prev, 2));
    } else if (step === 2) {
      setStep(3);
      setMaxAccessibleStep((prev) => Math.max(prev, 3));
    } else if (step === 3) {
      if (assignmentMode === 'multiple' && assigneeIds.length === 0) {
        setSaveError('Select at least one assignee for multiple-member assignment.');
        toast.error('Select at least one assignee.');
        return;
      }
      if (!dueDate) {
        setSaveError('Target due date is required.');
        toast.error('Target due date is required.');
        return;
      }
      if (priority === 'URGENT' && !dueTime) {
        setSaveError('Due time is required for urgent tasks.');
        toast.error('Due time is required for urgent tasks.');
        return;
      }
      setStep(4);
      setMaxAccessibleStep((prev) => Math.max(prev, 4));
    }
  };

  const goToPrevStep = () => {
    setSaveError('');
    setStep((prev) => Math.max(1, prev - 1));
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError('');

    if (!title.trim()) {
      setSaveError('Task title is required.');
      setStep(1);
      return;
    }
    if (assignmentMode === 'multiple' && assigneeIds.length === 0) {
      setSaveError('Select at least one assignee for multiple-member assignment.');
      setStep(3);
      return;
    }
    if (!dueDate) {
      setSaveError('Target due date is required.');
      setStep(3);
      return;
    }

    const finalDueDate =
      priority === 'URGENT' && dueTime
        ? new Date(`${dueDate}T${dueTime}`).toISOString()
        : dueDate;

    try {
      const basePayload = {
        title: title.trim(),
        description: description.trim() || undefined,
        dueDate: finalDueDate,
        points: 10,
        priority,
        departmentId: departmentId || undefined,
        isExpoTask,
      };

      const result = assignmentMode === 'multiple'
        ? await createMutation.mutateAsync({ ...basePayload, assigneeIds })
        : await createMutation.mutateAsync({ ...basePayload, assigneeId: assigneeId || undefined });

      const createdTasks = Array.isArray((result as any)?.tasks) ? (result as any).tasks : [result];
      const createdTaskIds = createdTasks.map((t: any) => t?.id).filter(Boolean) as string[];

      let failedUploads = 0;
      if (pendingFiles.length > 0 && createdTaskIds.length > 0) {
        setIsUploading(true);
        const uploadResults = await Promise.allSettled(
          createdTaskIds.flatMap((taskId) => pendingFiles.map((f) => taskAttachmentsApi.uploadFile(taskId, f)))
        );
        setIsUploading(false);
        failedUploads = uploadResults.filter((r) => r.status === 'rejected').length;
      }

      if (assignmentMode === 'multiple') {
        toast.success(`Created ${createdTasks.length} task${createdTasks.length === 1 ? '' : 's'} for ${assigneeIds.length} member${assigneeIds.length === 1 ? '' : 's'}.`);
      } else {
        const newTask = createdTasks[0];
        const assigneeName =
          newTask?.assignee?.name ?? activeUsers.find((u) => u.id === newTask?.assigneeId)?.name;
        toast.success(
          assigneeName
            ? `Task assigned to ${assigneeName} successfully!`
            : 'Task created successfully!'
        );
      }

      if (failedUploads > 0) {
        toast.error(`${failedUploads} attachment upload${failedUploads === 1 ? '' : 's'} failed. Tasks were created; you can attach files from task details.`);
      }

      navigate('/ceo/tasks');
    } catch (err: any) {
      setIsUploading(false);
      const msg = getApiErrorMessage(err, 'Failed to assign task.');
      setSaveError(msg);
    }
  };

  return (
    <PageShell title="Assign New Task">
      <div className="max-w-4xl mx-auto flex flex-col gap-6">
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate('/ceo/tasks')}
            className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
          >
            <ArrowLeft size={14} /> Back to Tasks
          </button>
          <span className="text-xs text-[var(--text-tertiary)] font-mono">
            Task Assignment Wizard
          </span>
        </div>

        <div>
          <h1 className="page-title">Task Assignment Wizard</h1>
          <p className="page-subtitle">
            Configure objectives, set deadlines, and assign tasks to team members
          </p>
        </div>

        <TaskWizardStepper
          currentStep={step}
          maxAccessibleStep={maxAccessibleStep}
          onStepClick={(s) => setStep(s)}
        />

        <div className="p-1 rounded-[22px] bg-gradient-to-b from-[var(--border-bright)]/40 to-[var(--border)]/20 dark:from-white/10 dark:to-white/5 border border-[var(--border-subtle)] shadow-[var(--shadow-md)] relative">
          <div className="p-6 rounded-[18px] bg-[var(--bg-surface)] flex flex-col gap-6 relative overflow-hidden">
            <AnimatePresence mode="wait">
              {step === 1 && (
                <motion.div
                  key="step1"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.25 }}
                  className="flex flex-col gap-6"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
                    <div>
                      <h2 className="text-base font-bold text-[var(--text-primary)]">
                        Step 1: Task Basics & Scope
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Define task title, priority urgency, and target department
                      </p>
                    </div>

                    <AITaskGenerator
                      current={{ title, description, priority, dueDate }}
                      onApply={(fields) => handleAiApply(fields)}
                      onClear={handleAiClear}
                      onGeneratingChange={setGenerating}
                      disabled={generating}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Task Title <span className="text-red-400">*</span>
                    </label>
                    <div className="fw">
                      <input
                        type="text"
                        required
                        placeholder="e.g. Audit Q3 Security Vulnerabilities"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="input bg-[var(--bg-base)] text-sm font-medium h-11"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button type="button" onClick={() => setIsExpoTask(false)} className={`rounded-xl border p-3 text-left transition-colors ${!isExpoTask ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--text-primary)]' : 'border-[var(--border-subtle)] bg-[var(--bg-base)] text-[var(--text-secondary)]'}`}>
                      <strong className="block text-sm">Regular task</strong><span className="text-xs">Standard company work.</span>
                    </button>
                    <button type="button" onClick={() => setIsExpoTask(true)} className={`rounded-xl border p-3 text-left transition-colors ${isExpoTask ? 'border-emerald-500 bg-emerald-500/10 text-[var(--text-primary)]' : 'border-[var(--border-subtle)] bg-[var(--bg-base)] text-[var(--text-secondary)]'}`}>
                      <strong className="block text-sm">Malakand Expo task</strong><span className="text-xs">Visible in both regular Tasks and the Expo workspace.</span>
                    </button>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">Assignment</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => { setAssignmentMode('single'); setAssigneeIds([]); }}
                        className={`rounded-xl border p-3 text-left transition-colors ${assignmentMode === 'single' ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--text-primary)]' : 'border-[var(--border-subtle)] bg-[var(--bg-base)] text-[var(--text-secondary)]'}`}
                      >
                        <strong className="block text-sm">Single member</strong>
                        <span className="text-xs">Create one task for one assignee.</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => { setAssignmentMode('multiple'); setAssigneeId(''); }}
                        className={`rounded-xl border p-3 text-left transition-colors ${assignmentMode === 'multiple' ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--text-primary)]' : 'border-[var(--border-subtle)] bg-[var(--bg-base)] text-[var(--text-secondary)]'}`}
                      >
                        <strong className="block text-sm">Multiple members</strong>
                        <span className="text-xs">Create the same task for each selected member.</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Priority Level
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {PRIORITY_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setPriority(opt.value)}
                          className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                            priority === opt.value
                              ? `${opt.color} ring-2 ring-blue-500/30 shadow-sm scale-[1.02]`
                              : 'bg-[var(--bg-base)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
                      <Building2 size={13} className="text-indigo-500" />
                      Department Scope (Optional)
                    </label>
                    <div className="fw fw--sm" style={{ '--dl': '-4s' } as React.CSSProperties}>
                      <select
                        data-dropdown
                        value={departmentId}
                        onChange={(e) => setDepartmentId(e.target.value)}
                      >
                        <option value="">All Departments (General)</option>
                        {departments?.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </motion.div>
              )}

              {step === 2 && (
                <motion.div
                  key="step2"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.25 }}
                  className="flex flex-col gap-6"
                >
                  <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
                    <div>
                      <h2 className="text-base font-bold text-[var(--text-primary)]">
                        Step 2: Objectives & Attachments
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Provide detailed instructions, deliverables, and supporting documents
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setDescription(DESCRIPTION_TEMPLATE)}
                      className="btn btn--ghost text-xs h-8 px-2.5 border border-[var(--border-subtle)]"
                    >
                      <FileText size={13} /> Load Template
                    </button>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                      Task Description & Guidelines
                    </label>
                    <div className="min-h-[220px]">
                      <RichTextEditor
                        content={description}
                        onChange={setDescription}
                        placeholder="Detail expected objectives, acceptance criteria, and notes..."
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
                      <Paperclip size={13} className="text-blue-500" />
                      Attached Files ({pendingFiles.length})
                    </label>

                    <div className="p-4 rounded-xl border border-dashed border-[var(--border-bright)] bg-[var(--bg-base)] flex flex-col items-center justify-center gap-2 text-center relative hover:bg-[var(--bg-surface-2)]/50 transition-colors">
                      <input
                        type="file"
                        multiple
                        onChange={(e) => {
                          if (e.target.files) {
                            setPendingFiles((prev) => [
                              ...prev,
                              ...Array.from(e.target.files!),
                            ]);
                          }
                        }}
                        className="absolute inset-0 opacity-0 cursor-pointer"
                      />
                      <Paperclip size={20} className="text-[var(--text-tertiary)]" />
                      <div className="text-xs font-medium text-[var(--text-primary)]">
                        Click or drag files here to attach
                      </div>
                      <div className="text-[10px] text-[var(--text-tertiary)]">
                        Supports images, PDFs, spreadsheets, and documents
                      </div>
                    </div>

                    {pendingFiles.length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-2">
                        {pendingFiles.map((f, idx) => (
                          <div
                            key={idx}
                            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] text-xs"
                          >
                            <span className="font-medium text-[var(--text-primary)] truncate max-w-[160px]">
                              {f.name}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="text-[var(--text-tertiary)] hover:text-red-400 p-0.5"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </motion.div>
              )}

              {step === 3 && (
                <motion.div
                  key="step3"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.25 }}
                  className="flex flex-col gap-6"
                >
                  <div className="pb-3 border-b border-[var(--border-subtle)]">
                    <h2 className="text-base font-bold text-[var(--text-primary)]">
                      Step 3: Assignee & Target Schedule
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Assign to a team member and set target deadline
                    </p>
                  </div>

                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
                        <UserCheck size={13} className="text-emerald-500" />
                        {assignmentMode === 'multiple' ? 'Select Assignees' : 'Select Assignee'}
                      </label>
                      <span className="text-[11px] text-[var(--text-tertiary)] font-mono">
                        {assignmentMode === 'multiple'
                          ? `${assigneeIds.length} selected`
                          : selectedAssignee ? `Selected: ${selectedAssignee.name}` : 'Unassigned'}
                      </span>
                    </div>

                    <div className="relative">
                      <Search
                        size={14}
                        className="absolute left-3 top-1/2 -translate-y-1/2 z-10 pointer-events-none text-[var(--text-tertiary)]"
                      />
                      <div className="fw fw--sm" style={{ '--dl': '-2s' } as React.CSSProperties}>
                        <input
                          type="text"
                          placeholder="Search team members by name or role..."
                          value={assigneeSearch}
                          onChange={(e) => setAssigneeSearch(e.target.value)}
                          className="input search-input"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 max-h-56 overflow-y-auto p-1 pr-2 border border-[var(--border-subtle)] rounded-xl bg-[var(--bg-base)]">
                      {assignmentMode === 'single' && (
                        <div
                          onClick={() => setAssigneeId('')}
                          className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center gap-3 ${
                            assigneeId === ''
                              ? 'bg-blue-500/10 border-blue-500/30 text-blue-500'
                              : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-2)]'
                          }`}
                        >
                          <div className="w-8 h-8 rounded-full bg-[var(--bg-surface-2)] flex items-center justify-center text-[var(--text-tertiary)]">
                            <UserCheck size={14} />
                          </div>
                          <div>
                            <div className="text-xs font-semibold text-[var(--text-primary)]">
                              Unassigned
                            </div>
                            <div className="text-[10px] text-[var(--text-tertiary)]">
                              Leave open for grabs
                            </div>
                          </div>
                        </div>
                      )}

                      {filteredUsers.map((u) => {
                        const isSelected = assignmentMode === 'multiple' ? assigneeIds.includes(u.id) : assigneeId === u.id;
                        return (
                          <div
                            key={u.id}
                            onClick={() => assignmentMode === 'multiple' ? toggleAssignee(u.id) : setAssigneeId(u.id)}
                            className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center gap-3 ${
                              isSelected
                                ? 'bg-blue-500/10 border-blue-500/40 shadow-sm ring-1 ring-blue-500/30'
                                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-2)]'
                            }`}
                          >
                            {assignmentMode === 'multiple' && (
                              <input
                                type="checkbox"
                                checked={isSelected}
                                readOnly
                                className="accent-blue-500 w-4 h-4"
                              />
                            )}
                            <GAvatar size="sm" name={u.name} src={u.avatarUrl} />
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                {u.name}
                              </div>
                              <div className="text-[10px] text-[var(--text-tertiary)] truncate">
                                {u.role}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                    <GDatePicker
                      label="Target Due Date *"
                      value={dueDate}
                      onChange={(val) => setDueDate(val)}
                    />

                    <GTimePicker
                      label={
                        priority === 'URGENT'
                          ? 'Due Time * (Urgent Task)'
                          : 'Due Time (Optional)'
                      }
                      value={dueTime}
                      onChange={(val) => setDueTime(val)}
                    />
                  </div>
                </motion.div>
              )}

              {step === 4 && (
                <motion.div
                  key="step4"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.25 }}
                  className="flex flex-col gap-6"
                >
                  <div className="pb-3 border-b border-[var(--border-subtle)]">
                    <h2 className="text-base font-bold text-[var(--text-primary)]">
                      Step 4: Review & Final Confirmation
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Verify task configuration before officially assigning
                    </p>
                  </div>

                  <div className="p-5 rounded-2xl bg-[var(--bg-base)] border border-[var(--border)] shadow-[var(--shadow-sm)] flex flex-col gap-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-[10px] uppercase font-bold tracking-widest text-blue-500">
                          Task Summary Preview
                        </span>
                        <h3 className="text-lg font-bold text-[var(--text-primary)] mt-1">
                          {title}
                        </h3>
                      </div>

                      <span
                        className={`text-xs px-2.5 py-1 rounded-full font-bold uppercase border ${
                          PRIORITY_OPTIONS.find((p) => p.value === priority)?.color
                        }`}
                      >
                        {priority} Priority
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[var(--border-subtle)] text-xs">
                      <div className="flex items-center gap-2">
                        <UserCheck size={14} className="text-emerald-500" />
                        <div>
                          <div className="text-[10px] text-[var(--text-tertiary)]">{assignmentMode === 'multiple' ? 'Assignees' : 'Assignee'}</div>
                          <div className="font-semibold text-[var(--text-primary)]">
                            {assignmentMode === 'multiple'
                              ? (selectedAssignees.length > 0 ? `${selectedAssignees.length} member${selectedAssignees.length === 1 ? '' : 's'}` : 'None selected')
                              : (selectedAssignee ? selectedAssignee.name : 'Unassigned')}
                          </div>
                          {assignmentMode === 'multiple' && selectedAssignees.length > 0 && (
                            <div className="text-[10px] text-[var(--text-tertiary)] mt-0.5 line-clamp-2">
                              {selectedAssignees.map((u) => u.name).join(', ')}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Calendar size={14} className="text-blue-500" />
                        <div>
                          <div className="text-[10px] text-[var(--text-tertiary)]">Target Deadline</div>
                          <div className="font-semibold text-[var(--text-primary)]">
                            {dueDate
                              ? `${new Date(dueDate).toLocaleDateString(undefined, {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric',
                                })} ${dueTime ? `@ ${dueTime}` : ''}`
                              : 'Not set'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Building2 size={14} className="text-indigo-500" />
                        <div>
                          <div className="text-[10px] text-[var(--text-tertiary)]">Department</div>
                          <div className="font-semibold text-[var(--text-primary)]">
                            {selectedDepartment ? selectedDepartment.name : 'General'}
                          </div>
                        </div>
                      </div>
                    </div>

                    {description && (
                      <div className="pt-3 border-t border-[var(--border-subtle)]">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-tertiary)] mb-1">
                          Instructions Preview
                        </div>
                        <div
                          className="text-xs text-[var(--text-secondary)] leading-relaxed max-h-24 overflow-y-auto prose prose-sm dark:prose-invert"
                          dangerouslySetInnerHTML={{ __html: description }}
                        />
                      </div>
                    )}

                    {pendingFiles.length > 0 && (
                      <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                        <Paperclip size={13} className="text-blue-500" />
                        <span>
                          {pendingFiles.length} file{pendingFiles.length === 1 ? '' : 's'} attached
                        </span>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {saveError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-medium flex items-center gap-2">
                <AlertTriangle size={15} />
                <span>{saveError}</span>
              </div>
            )}

            <div className="flex items-center justify-between pt-4 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={goToPrevStep}
                disabled={step === 1}
                className="btn btn--ghost text-xs px-4 h-9 disabled:opacity-40"
              >
                <ArrowLeft size={14} /> Back
              </button>

              {step < 4 ? (
                <button
                  type="button"
                  onClick={goToNextStep}
                  className="btn btn--primary text-xs px-5 h-9 font-semibold shadow-sm"
                >
                  Continue <ArrowRight size={14} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinalSubmit}
                  disabled={createMutation.isPending || isUploading}
                  className="btn btn--primary text-xs px-6 h-10 font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md flex items-center gap-2"
                >
                  {createMutation.isPending || isUploading ? (
                    <>
                      <Loader2 size={15} className="animate-spin" /> Assigning Task...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={15} /> Confirm & Assign Task
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
