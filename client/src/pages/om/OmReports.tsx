import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { apiClient } from '../../api/client';
import { generateLeaveReportPDF, generateTaskReportPDF, type LeaveReportData, type TaskReportData } from '../../components/ReportPDF';
import { GSpinner } from '../../components/ui/GSpinner';
import { GCard } from '../../components/ui/GCard';
import { useToast } from '../../components/ui/Toast';
import { Download, RefreshCw, FileText, AlertCircle } from 'lucide-react';
import '../tasks.css';
import '../phase6.css';

export default function OmReports() {
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<'LEAVE' | 'TASK'>('TASK');

  // Leave filters
  const [selectedUser, setSelectedUser] = useState<string>('');
  const [selectedDept, setSelectedDept] = useState<string>(() => searchParams.get('deptId') || '');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [dateError, setDateError] = useState<string>('');

  // Task filters
  const [taskUser, setTaskUser] = useState<string>('');
  const [taskDept, setTaskDept] = useState<string>('');
  const [taskStatus, setTaskStatus] = useState<string>('ALL');
  const [taskFromDate, setTaskFromDate] = useState<string>('');
  const [taskToDate, setTaskToDate] = useState<string>('');
  const [taskDateError, setTaskDateError] = useState<string>('');

  // Validate leave dates
  useEffect(() => {
    if (fromDate && toDate && new Date(fromDate) > new Date(toDate)) {
      setDateError('"From Date" cannot be after "To Date"');
    } else {
      setDateError('');
    }
  }, [fromDate, toDate]);

  // Validate task dates
  useEffect(() => {
    if (taskFromDate && taskToDate && new Date(taskFromDate) > new Date(taskToDate)) {
      setTaskDateError('"From Date" cannot be after "To Date"');
    } else {
      setTaskDateError('');
    }
  }, [taskFromDate, taskToDate]);

  // Fetch users for filter
  const { data: users = [] } = useQuery({
    queryKey: ['om', 'reports', 'users'],
    queryFn: async () => {
      const { data } = await apiClient.get<any[]>('/api/om/users');
      return data;
    },
  });

  // Fetch departments for filter
  const { data: departments = [] } = useQuery({
    queryKey: ['om', 'reports', 'departments'],
    queryFn: async () => {
      const { data } = await apiClient.get<any[]>('/api/om/departments');
      return data;
    },
  });

  // Query Leave Report Data
  const { data: leaves = [], isLoading, isError } = useQuery({
    queryKey: ['om', 'reports', 'leave-data', selectedUser, selectedDept, fromDate, toDate],
    queryFn: async () => {
      if (dateError) return [];
      const { data } = await apiClient.get<LeaveReportData[]>('/api/om/reports/leave', {
        params: {
          userId: selectedUser || undefined,
          departmentId: selectedDept || undefined,
          startDate: fromDate || undefined,
          endDate: toDate || undefined,
        },
      });
      return data;
    },
    enabled: !dateError,
  });

  // Query Task Report Data
  const { data: tasks = [], isLoading: tasksLoading, isError: tasksError } = useQuery({
    queryKey: ['om', 'reports', 'task-data', taskUser, taskDept, taskStatus, taskFromDate, taskToDate],
    queryFn: async () => {
      if (taskDateError) return [];
      const { data } = await apiClient.get<TaskReportData[]>('/api/om/reports/tasks', {
        params: {
          userId: taskUser || undefined,
          departmentId: taskDept || undefined,
          status: taskStatus !== 'ALL' ? taskStatus : undefined,
          startDate: taskFromDate || undefined,
          endDate: taskToDate || undefined,
        },
      });
      return data;
    },
    enabled: activeTab === 'TASK' && !taskDateError,
  });

  const handleExportPDF = () => {
    if (dateError) {
      toast.error('Please fix the date range before exporting.');
      return;
    }

    if (leaves.length === 0) {
      toast.error('No leave records found to export.');
      return;
    }

    try {
      const selectedUserObj = users.find(u => u.id === selectedUser);
      const selectedDeptObj = departments.find(d => d.id === selectedDept);

      // Format date range string to reuse the existing 'month' field in the PDF generator
      let dateRangeStr = '';
      if (fromDate && toDate) {
        dateRangeStr = `${fromDate} to ${toDate}`;
      } else if (fromDate) {
        dateRangeStr = `From ${fromDate}`;
      } else if (toDate) {
        dateRangeStr = `Until ${toDate}`;
      } else {
        dateRangeStr = 'All Time';
      }

      generateLeaveReportPDF(leaves, {
        memberName: selectedUserObj?.name,
        departmentName: selectedDeptObj?.name,
        month: dateRangeStr, 
      });
      toast.success('Leave report PDF exported successfully!');
    } catch (err) {
      console.error(err);
      toast.error('Failed to generate PDF report.');
    }
  };

  const handleResetFilters = () => {
    setSelectedUser('');
    setSelectedDept('');
    setFromDate('');
    setToDate('');
    setDateError('');
  };

  const handleExportTaskPDF = () => {
    if (taskDateError) { toast.error('Please fix the date range before exporting.'); return; }
    if (tasks.length === 0) { toast.error('No task records found to export.'); return; }
    try {
      const memberObj = users.find((u) => u.id === taskUser);
      const deptObj = departments.find((d) => d.id === taskDept);
      let dateRange = '';
      if (taskFromDate && taskToDate) dateRange = `${taskFromDate} to ${taskToDate}`;
      else if (taskFromDate) dateRange = `From ${taskFromDate}`;
      else if (taskToDate) dateRange = `Until ${taskToDate}`;
      else dateRange = 'All Time';

      generateTaskReportPDF(tasks, {
        memberName: memberObj?.name,
        departmentName: deptObj?.name,
        status: taskStatus !== 'ALL' ? taskStatus : undefined,
        dateRange,
      });
      toast.success('Task report PDF exported successfully!');
    } catch (err) {
      console.error(err);
      toast.error('Failed to generate task PDF report.');
    }
  };

  const handleResetTaskFilters = () => {
    setTaskUser('');
    setTaskDept('');
    setTaskStatus('ALL');
    setTaskFromDate('');
    setTaskToDate('');
    setTaskDateError('');
  };

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Operations Reports" />
        <main className="page-area">
          <div className="flex flex-col gap-6 max-w-5xl mx-auto w-full text-[var(--text-primary)]">
            
            {/* Header */}
            <div>
              <h1 className="page-title text-2xl font-bold tracking-tight">Operations Reports Hub</h1>
              <p className="page-subtitle text-sm text-[var(--text-secondary)] mt-1">
                Generate, preview, and export official GFix Digital reports.
              </p>
            </div>

            {/* Tab Bar */}
            <div className="flex pb-3 gap-3">
              <button
                className={`px-6 py-3 text-sm font-bold rounded-xl transition-all ${
                  activeTab === 'TASK'
                    ? 'bg-[var(--accent)] text-white shadow-lg shadow-[var(--accent)]/30 scale-[1.02]'
                    : 'bg-[var(--bg-surface-3)] text-[var(--text-primary)] ring-1 ring-[var(--border)] hover:ring-[var(--accent)] hover:bg-[var(--bg-surface-2)] hover:scale-[1.01]'
                }`}
                onClick={() => setActiveTab('TASK')}
              >
                Task Reports
              </button>
              <button
                className={`px-6 py-3 text-sm font-bold rounded-xl transition-all ${
                  activeTab === 'LEAVE'
                    ? 'bg-[var(--accent)] text-white shadow-lg shadow-[var(--accent)]/30 scale-[1.02]'
                    : 'bg-[var(--bg-surface-3)] text-[var(--text-primary)] ring-1 ring-[var(--border)] hover:ring-[var(--accent)] hover:bg-[var(--bg-surface-2)] hover:scale-[1.01]'
                }`}
                onClick={() => setActiveTab('LEAVE')}
              >
                Leave & Absence Reports
              </button>
            </div>

            {activeTab === 'TASK' ? (
              <div className="flex flex-col gap-6">
                {/* Task Filters */}
                <GCard className="p-5 flex flex-col gap-4">
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                    <span className="text-sm font-bold">Filter Task Reports</span>
                    <button onClick={handleResetTaskFilters} className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition">
                      <RefreshCw size={12} /> Reset Filters
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Member</label>
                      <select value={taskUser} onChange={(e) => setTaskUser(e.target.value)} className="bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-md px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] cursor-pointer">
                        <option value="">All Members</option>
                        {users.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.role})</option>)}
                      </select>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Department</label>
                      <select value={taskDept} onChange={(e) => setTaskDept(e.target.value)} className="bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-md px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] cursor-pointer">
                        <option value="">All Departments</option>
                        {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                      </select>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Status</label>
                      <select value={taskStatus} onChange={(e) => setTaskStatus(e.target.value)} className="bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-md px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] cursor-pointer">
                        <option value="ALL">All Statuses</option>
                        <option value="TODO">To Do</option>
                        <option value="IN_PROGRESS">In Progress</option>
                        <option value="PENDING_APPROVAL">Pending Approval</option>
                        <option value="DONE">Done</option>
                        <option value="OVERDUE">Overdue</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Due From</label>
                      <input type="date" value={taskFromDate} onChange={(e) => setTaskFromDate(e.target.value)} className="bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-md px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]" />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Due To</label>
                      <input type="date" value={taskToDate} onChange={(e) => setTaskToDate(e.target.value)} className={`bg-[var(--bg-surface-2)] border rounded-md px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] ${taskDateError ? 'border-[var(--danger)]' : 'border-[var(--border)]'}`} />
                    </div>
                  </div>
                  {taskDateError && (
                    <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--danger)] bg-[var(--danger-muted)] px-3 py-2 rounded-md">
                      <AlertCircle size={14} /> {taskDateError}
                    </div>
                  )}
                  <div className="flex justify-end pt-2">
                    <button onClick={handleExportTaskPDF} disabled={tasks.length === 0 || !!taskDateError} className={`tasks-btn tasks-btn--primary flex items-center gap-2 ${taskDateError ? 'opacity-50 cursor-not-allowed' : ''}`} style={{ width: 'auto' }}>
                      <Download size={14} /> Export PDF Report
                    </button>
                  </div>
                </GCard>

                {/* Task Preview Table */}
                <GCard className="p-5 flex flex-col gap-4">
                  <span className="text-sm font-bold">Report Preview ({tasks.length} tasks)</span>
                  {tasksLoading ? (
                    <div className="flex justify-center items-center py-12"><GSpinner size="md" /></div>
                  ) : tasksError ? (
                    <div className="text-sm text-[var(--danger)] py-4">Failed to load task data.</div>
                  ) : tasks.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center">
                      <FileText size={36} className="text-[var(--text-tertiary)] mb-2" />
                      <span className="text-sm font-medium text-[var(--text-secondary)]">No tasks found</span>
                      <span className="text-xs text-[var(--text-tertiary)] mt-1">Adjust filters to see task data</span>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-[var(--border)] text-[var(--text-secondary)] font-medium">
                            <th className="py-2.5 font-semibold">Assignee</th>
                            <th className="py-2.5 font-semibold">Department</th>
                            <th className="py-2.5 font-semibold">Task</th>
                            <th className="py-2.5 font-semibold">Status</th>
                            <th className="py-2.5 font-semibold">Priority</th>
                            <th className="py-2.5 font-semibold text-center">Pts</th>
                            <th className="py-2.5 font-semibold">Due Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {tasks.map((task) => {
                            const priorityLabel = task.priority === 3 ? 'HIGH' : task.priority === 2 ? 'MEDIUM' : 'LOW';
                            const priorityColor = task.priority === 3 ? 'text-red-400 bg-red-950/20' : task.priority === 2 ? 'text-amber-400 bg-amber-950/20' : 'text-emerald-400 bg-emerald-950/20';
                            const statusColor: Record<string, string> = {
                              DONE: 'text-emerald-400 bg-emerald-950/20',
                              IN_PROGRESS: 'text-blue-400 bg-blue-950/20',
                              PENDING_APPROVAL: 'text-amber-400 bg-amber-950/20',
                              OVERDUE: 'text-red-400 bg-red-950/20',
                              TODO: 'text-[var(--text-secondary)] bg-[var(--bg-surface-3)]',
                            };
                            return (
                              <tr key={task.id} className="border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-surface-2)] transition">
                                <td className="py-3 font-medium">{task.assignee?.name ?? 'Unassigned'}</td>
                                <td className="py-3 text-[var(--text-secondary)]">{task.assignee?.department?.name ?? '—'}</td>
                                <td className="py-3 max-w-[200px] truncate" title={task.title}>{task.title}</td>
                                <td className="py-3">
                                  <span className={`text-xs font-semibold px-2 py-0.5 rounded ${statusColor[task.status] ?? ''}`}>
                                    {task.status.replace(/_/g, ' ')}
                                  </span>
                                </td>
                                <td className="py-3">
                                  <span className={`text-xs font-semibold px-2 py-0.5 rounded ${priorityColor}`}>{priorityLabel}</span>
                                </td>
                                <td className="py-3 text-center font-medium">{task.points}</td>
                                <td className="py-3 text-[var(--text-secondary)] text-xs">
                                  {task.dueDate ? new Date(task.dueDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </GCard>
              </div>
            ) : (
              <div className="flex flex-col gap-6">

                {/* Filters Card */}
                <GCard className="p-5 flex flex-col gap-4">
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                    <span className="text-sm font-bold">Filter Leave Reports</span>
                    <button
                      onClick={handleResetFilters}
                      className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
                    >
                      <RefreshCw size={12} /> Reset Filters
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    {/* User Filter */}
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Member</label>
                      <select
                        value={selectedUser}
                        onChange={(e) => setSelectedUser(e.target.value)}
                        className="bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-md px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] cursor-pointer"
                      >
                        <option value="">All Members</option>
                        {users.map((u) => (
                          <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
                        ))}
                      </select>
                    </div>

                    {/* Department Filter */}
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Department</label>
                      <select
                        value={selectedDept}
                        onChange={(e) => setSelectedDept(e.target.value)}
                        className="bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-md px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] cursor-pointer"
                      >
                        <option value="">All Departments</option>
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                    </div>

                    {/* From Date Filter */}
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">From Date</label>
                      <input
                        type="date"
                        value={fromDate}
                        onChange={(e) => setFromDate(e.target.value)}
                        className="bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-md px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                      />
                    </div>

                    {/* To Date Filter */}
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">To Date</label>
                      <input
                        type="date"
                        value={toDate}
                        onChange={(e) => setToDate(e.target.value)}
                        className={`bg-[var(--bg-surface-2)] border rounded-md px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] ${
                          dateError ? 'border-[var(--danger)]' : 'border-[var(--border)]'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Validation Error Message */}
                  {dateError && (
                    <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--danger)] bg-[var(--danger-muted)] px-3 py-2 rounded-md">
                      <AlertCircle size={14} />
                      {dateError}
                    </div>
                  )}

                  <div className="flex justify-end pt-2">
                    <button
                      onClick={handleExportPDF}
                      className={`tasks-btn tasks-btn--primary flex items-center gap-2 ${dateError ? 'opacity-50 cursor-not-allowed' : ''}`}
                      style={{ width: 'auto' }}
                      disabled={leaves.length === 0 || !!dateError}
                    >
                      <Download size={14} /> Export PDF Report
                    </button>
                  </div>
                </GCard>

                {/* Preview Table */}
                <GCard className="p-5 flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold">Report Preview ({leaves.length} records)</span>
                  </div>

                  {isLoading ? (
                    <div className="flex justify-center items-center py-12">
                      <GSpinner size="md" />
                    </div>
                  ) : isError ? (
                    <div className="text-sm text-[var(--danger)] py-4">Failed to load preview data.</div>
                  ) : leaves.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center">
                      <FileText size={36} className="text-[var(--text-tertiary)] mb-2" />
                      <span className="text-sm font-medium text-[var(--text-secondary)]">No records found</span>
                      <span className="text-xs text-[var(--text-tertiary)] mt-1">Adjust filters to see leave data</span>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-[var(--border)] text-[var(--text-secondary)] font-medium">
                            <th className="py-2.5 font-semibold">Member</th>
                            <th className="py-2.5 font-semibold">Department</th>
                            <th className="py-2.5 font-semibold">Type</th>
                            <th className="py-2.5 font-semibold">Date Range</th>
                            <th className="py-2.5 font-semibold text-center">Duration</th>
                            <th className="py-2.5 font-semibold">Status</th>
                            <th className="py-2.5 font-semibold">Reviewed By</th>
                          </tr>
                        </thead>
                        <tbody>
                          {leaves.map((leave) => {
                            const start = new Date(leave.startDate);
                            const end = new Date(leave.endDate);
                            const diffTime = Math.abs(end.getTime() - start.getTime());
                            const durationDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

                            return (
                              <tr key={leave.id} className="border-b border-[var(--border-subtle)] last:border-0 hover:bg-[var(--bg-surface-2)] transition">
                                <td className="py-3 font-medium text-[var(--text-primary)]">{leave.user.name}</td>
                                <td className="py-3 text-[var(--text-secondary)]">{leave.user.department?.name ?? 'Unassigned'}</td>
                                <td className="py-3">
                                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-[var(--bg-surface-3)] text-[var(--text-secondary)]">
                                    {leave.type}
                                  </span>
                                </td>
                                <td className="py-3 text-[var(--text-secondary)] text-xs">
                                  {start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} - {end.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                                </td>
                                <td className="py-3 text-center font-medium text-[var(--text-primary)]">{durationDays} d</td>
                                <td className="py-3">
                                  <span className={`text-xs font-semibold px-2 py-0.5 rounded ${
                                    leave.status === 'APPROVED' ? 'bg-emerald-950/20 text-emerald-400' :
                                    leave.status === 'REJECTED' ? 'bg-red-950/20 text-red-400' :
                                    'bg-amber-950/20 text-amber-400'
                                  }`}>
                                    {leave.status}
                                  </span>
                                </td>
                                <td className="py-3 text-[var(--text-secondary)]">{leave.reviewer?.name ?? 'N/A'}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </GCard>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}