import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Inbox,
  Send,
  Layers,
  Plus,
  Search,
  Clock,
  CheckCircle,
  XCircle,
  AlertTriangle,
  ArrowRight,
  User,
  Building2,
  Calendar,
  Trash2,
  Check,
  RotateCcw,
  Sparkles,
  ChevronRight,
  MessageSquare
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../components/ui/Toast';
import { GCard } from '../../components/ui/GCard';
import { GBadge } from '../../components/ui/GBadge';
import { GAvatar } from '../../components/ui/GAvatar';
import { GModal } from '../../components/ui/GModal';
import { GDatePicker } from '../../components/ui/GDatePicker';
import PageShell from '../../components/layout/PageShell';
import { serviceRequestsApi, type ServiceRequest } from '../../api/serviceRequests';
import { departmentsApi, type DepartmentItem, type DepartmentMember } from '../../api/departments';

type RequestTab = 'incoming' | 'outgoing' | 'all';
type StatusFilter = 'ALL' | 'PENDING' | 'ACCEPTED' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED';

const PRIORITY_BADGES: Record<string, { label: string; color: string; border: string; bg: string }> = {
  LOW: { label: 'Low', color: 'text-slate-400', border: 'border-slate-500/20', bg: 'bg-slate-500/10' },
  NORMAL: { label: 'Normal', color: 'text-blue-400', border: 'border-blue-500/20', bg: 'bg-blue-500/10' },
  HIGH: { label: 'High', color: 'text-amber-400', border: 'border-amber-500/20', bg: 'bg-amber-500/10' },
  URGENT: { label: 'Urgent', color: 'text-rose-400', border: 'border-rose-500/20', bg: 'bg-rose-500/10' },
};

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string; icon: React.ElementType }> = {
  PENDING: { label: 'Pending Review', color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/20', icon: Clock },
  ACCEPTED: { label: 'Accepted', color: 'text-blue-400', bg: 'bg-blue-500/10 border-blue-500/20', icon: Check },
  IN_PROGRESS: { label: 'In Progress', color: 'text-purple-400', bg: 'bg-purple-500/10 border-purple-500/20', icon: RotateCcw },
  COMPLETED: { label: 'Completed', color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/20', icon: CheckCircle },
  REJECTED: { label: 'Rejected', color: 'text-rose-400', bg: 'bg-rose-500/10 border-rose-500/20', icon: XCircle },
};

export default function ServiceRequestsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();

  const isExec = user?.role === 'CEO' || user?.role === 'MD' || !!(user as any)?.isOM;

  const [activeTab, setActiveTab] = useState<RequestTab>('incoming');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals & Selected
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<ServiceRequest | null>(null);

  // New Request Form State
  const [toDeptId, setToDeptId] = useState('');
  const [reqTitle, setReqTitle] = useState('');
  const [reqDesc, setReqDesc] = useState('');
  const [reqPriority, setReqPriority] = useState<'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'>('NORMAL');
  const [reqDueDate, setReqDueDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Status update prompt states
  const [resolutionPromptOpen, setResolutionPromptOpen] = useState(false);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [rejectPromptOpen, setRejectPromptOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  // Assignee selection
  const [assigneeId, setAssigneeId] = useState<string>('');

  // Queries
  const { data: requests = [], isLoading: requestsLoading } = useQuery({
    queryKey: ['service-requests', activeTab, statusFilter, searchQuery],
    queryFn: async () => {
      const res = await serviceRequestsApi.list({
        type: activeTab,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        search: searchQuery.trim() || undefined,
      });
      return res.data;
    },
  });

  const { data: departments = [] } = useQuery({
    queryKey: ['departments', 'all'],
    queryFn: departmentsApi.getAll,
  });

  // Fetch members of target department when detail modal is open for assignment
  const { data: targetDeptMembers = [] } = useQuery({
    queryKey: ['departments', selectedRequest?.toDepartmentId, 'members'],
    queryFn: () => departmentsApi.getMembers(selectedRequest!.toDepartmentId),
    enabled: !!selectedRequest?.toDepartmentId && detailModalOpen,
  });

  // Calculate statistics
  const totalCount = requests.length;
  const pendingCount = requests.filter((r) => r.status === 'PENDING').length;
  const inProgressCount = requests.filter((r) => r.status === 'IN_PROGRESS' || r.status === 'ACCEPTED').length;
  const completedCount = requests.filter((r) => r.status === 'COMPLETED').length;

  // Handle Create Request
  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqTitle.trim()) {
      toast.error('Title is required');
      return;
    }
    if (!toDeptId) {
      toast.error('Please select the department you need help from');
      return;
    }
    if (!reqDesc.trim()) {
      toast.error('Please provide a description of the request');
      return;
    }

    try {
      setIsSubmitting(true);
      await serviceRequestsApi.create({
        title: reqTitle.trim(),
        description: reqDesc.trim(),
        toDepartmentId: toDeptId,
        priority: reqPriority,
        dueDate: reqDueDate || undefined,
      });
      toast.success('Service request submitted successfully!');
      qc.invalidateQueries({ queryKey: ['service-requests'] });
      setCreateModalOpen(false);
      setReqTitle('');
      setReqDesc('');
      setToDeptId('');
      setReqPriority('NORMAL');
      setReqDueDate('');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to submit service request');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Status updates
  const handleUpdateStatus = async (status: string, notes?: string) => {
    if (!selectedRequest) return;
    try {
      const res = await serviceRequestsApi.update(selectedRequest.id, {
        status,
        resolutionNotes: notes,
      });
      toast.success(`Request marked as ${status.replace('_', ' ')}`);
      setSelectedRequest(res.data);
      qc.invalidateQueries({ queryKey: ['service-requests'] });
      setResolutionPromptOpen(false);
      setRejectPromptOpen(false);
      setResolutionNotes('');
      setRejectReason('');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update request status');
    }
  };

  // Assign user
  const handleAssignUser = async (targetUserId: string) => {
    if (!selectedRequest) return;
    try {
      const res = await serviceRequestsApi.update(selectedRequest.id, {
        assigneeId: targetUserId || null,
        status: selectedRequest.status === 'PENDING' ? 'ACCEPTED' : undefined,
      });
      toast.success(targetUserId ? 'Assignee assigned successfully' : 'Assignee unassigned');
      setSelectedRequest(res.data);
      qc.invalidateQueries({ queryKey: ['service-requests'] });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to update assignee');
    }
  };

  // Delete request
  const handleDeleteRequest = async () => {
    if (!selectedRequest) return;
    if (!window.confirm('Are you sure you want to delete this service request?')) return;
    try {
      await serviceRequestsApi.delete(selectedRequest.id);
      toast.success('Service request deleted');
      setDetailModalOpen(false);
      setSelectedRequest(null);
      qc.invalidateQueries({ queryKey: ['service-requests'] });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to delete request');
    }
  };

  const isTargetDeptMember =
    selectedRequest &&
    (user?.departmentId === selectedRequest.toDepartmentId || isExec || user?.role === 'LEADER');

  const isOwner = selectedRequest && (selectedRequest.requesterId === user?.id || isExec);

  return (
    <PageShell title="Inter-Department Service Requests">
      <div className="flex flex-col gap-6 max-w-7xl mx-auto">
        {/* Header bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[var(--text-primary)] flex items-center gap-2.5">
              <Layers className="text-[var(--accent)]" size={26} />
              <span>Service Requests</span>
            </h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Collaborate and request deliverables, design assets, and technical support across departments.
            </p>
          </div>

          <button
            onClick={() => setCreateModalOpen(true)}
            className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white font-medium text-xs rounded-xl shadow-md shadow-[var(--accent)]/15 transition-all"
          >
            <Plus size={16} />
            <span>New Service Request</span>
          </button>
        </div>

        {/* Stats Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <GCard className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-[var(--text-tertiary)] uppercase tracking-wider">Total Requests</p>
              <p className="text-xl font-bold text-[var(--text-primary)] mt-1">{totalCount}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)]">
              <Layers size={18} />
            </div>
          </GCard>

          <GCard className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-amber-500 uppercase tracking-wider">Pending Review</p>
              <p className="text-xl font-bold text-[var(--text-primary)] mt-1">{pendingCount}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
              <Clock size={18} />
            </div>
          </GCard>

          <GCard className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-purple-400 uppercase tracking-wider">In Progress</p>
              <p className="text-xl font-bold text-[var(--text-primary)] mt-1">{inProgressCount}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-400 flex items-center justify-center">
              <RotateCcw size={18} />
            </div>
          </GCard>

          <GCard className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-emerald-500 uppercase tracking-wider">Completed</p>
              <p className="text-xl font-bold text-[var(--text-primary)] mt-1">{completedCount}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
              <CheckCircle size={18} />
            </div>
          </GCard>
        </div>

        {/* Tab & Filter Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[var(--bg-surface-2)]/50 p-2.5 rounded-2xl border border-[var(--border)]">
          {/* Main Tabs */}
          <div className="flex items-center gap-1 bg-[var(--bg-elevated)] p-1 rounded-xl border border-[var(--border)] max-w-full overflow-x-auto">
            <button
              onClick={() => setActiveTab('incoming')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                activeTab === 'incoming'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Inbox size={14} />
              <span>Incoming to My Team</span>
            </button>

            <button
              onClick={() => setActiveTab('outgoing')}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                activeTab === 'outgoing'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Send size={14} />
              <span>Requested by My Team</span>
            </button>

            {isExec && (
              <button
                onClick={() => setActiveTab('all')}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                  activeTab === 'all'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Building2 size={14} />
                <span>All Departments</span>
              </button>
            )}
          </div>

          {/* Search and Status Filters */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap min-w-0">
            <div className="relative flex-1 min-w-0 sm:w-56">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <div className="fw"><input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search requests..."
                className="w-full pl-8 pr-3 py-1.5 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-xl text-xs text-[var(--text-primary)] focus:outline-none"
              /></div>
            </div>

            <div className="fw fw--auto fw--elevated">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              aria-label="Filter requests by status"
              className="px-3 py-1.5 bg-[var(--bg-elevated)] border border-[var(--border)] rounded-xl text-xs text-[var(--text-primary)] focus:outline-none cursor-pointer"
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="ACCEPTED">Accepted</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
              <option value="REJECTED">Rejected</option>
            </select>
            </div>
          </div>
        </div>

        {/* Requests List */}
        {requestsLoading ? (
          <div className="p-12 text-center text-xs text-[var(--text-tertiary)] flex flex-col items-center gap-3">
            <div className="w-6 h-6 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin" />
            <span>Loading service requests...</span>
          </div>
        ) : requests.length === 0 ? (
          <GCard className="p-12 text-center flex flex-col items-center justify-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-muted)]">
              <Inbox size={24} />
            </div>
            <div className="max-w-sm">
              <h3 className="font-semibold text-sm text-[var(--text-primary)]">No Service Requests Found</h3>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                {searchQuery || statusFilter !== 'ALL'
                  ? 'No requests match your current filters. Try changing or clearing your search.'
                  : 'Start a collaborative request with another department whenever you need their expertise or deliverables.'}
              </p>
            </div>
            <button
              onClick={() => setCreateModalOpen(true)}
              className="mt-2 flex items-center gap-1.5 px-3 py-1.5 bg-[var(--accent)] text-white text-xs font-semibold rounded-xl"
            >
              <Plus size={14} /> New Request
            </button>
          </GCard>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {requests.map((req) => {
              const statusCfg = STATUS_CONFIG[req.status] || STATUS_CONFIG.PENDING;
              const StatusIcon = statusCfg.icon;
              const priorityCfg = PRIORITY_BADGES[req.priority] || PRIORITY_BADGES.NORMAL;

              return (
                <motion.div
                  key={req.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  onClick={() => {
                    setSelectedRequest(req);
                    setDetailModalOpen(true);
                  }}
                  className="group cursor-pointer rounded-2xl bg-[var(--bg-surface-2)]/60 hover:bg-[var(--bg-surface-2)] border border-[var(--border)] hover:border-[var(--border-strong)] p-4 transition-all hover:shadow-md flex flex-col justify-between gap-3"
                >
                  <div className="flex flex-col gap-2.5">
                    {/* Top row: Dept flow + Status */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium flex-wrap">
                        <span
                          className="px-2 py-0.5 rounded-md font-semibold text-xs text-white"
                          style={{ backgroundColor: req.fromDepartment?.color || '#6366f1' }}
                        >
                          {req.fromDepartment?.name || 'Department'}
                        </span>
                        <ArrowRight size={12} className="text-[var(--text-tertiary)]" />
                        <span
                          className="px-2 py-0.5 rounded-md font-semibold text-xs text-white"
                          style={{ backgroundColor: req.toDepartment?.color || '#3b82f6' }}
                        >
                          {req.toDepartment?.name || 'Department'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${priorityCfg.bg} ${priorityCfg.color} ${priorityCfg.border}`}
                        >
                          {priorityCfg.label}
                        </span>
                        <span
                          className={`flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusCfg.bg} ${statusCfg.color}`}
                        >
                          <StatusIcon size={11} />
                          <span>{statusCfg.label}</span>
                        </span>
                      </div>
                    </div>

                    {/* Title & Description */}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono text-[var(--text-tertiary)]">
                          #SR-{String(req.number).padStart(4, '0')}
                        </span>
                        <h3 className="font-bold text-sm text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors line-clamp-1">
                          {req.title}
                        </h3>
                      </div>
                      <p className="text-xs text-[var(--text-secondary)] line-clamp-2 mt-1 leading-relaxed">
                        {req.description}
                      </p>
                    </div>
                  </div>

                  {/* Bottom row: Requester, Assignee & Due Date */}
                  <div className="flex items-center justify-between text-xs text-[var(--text-tertiary)] pt-2.5 border-t border-[var(--border)]/50">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5" title={`Requested by ${req.requester.name}`}>
                        <GAvatar name={req.requester.name} src={req.requester.avatarUrl || undefined} size="xs" />
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">{req.requester.name}</span>
                      </div>

                      {req.assignee && (
                        <div className="flex items-center gap-1.5" title={`Assigned to ${req.assignee.name}`}>
                          <span className="text-[10px] text-[var(--text-tertiary)]">Assigned:</span>
                          <GAvatar name={req.assignee.name} src={req.assignee.avatarUrl || undefined} size="xs" />
                          <span className="text-[11px] font-medium text-[var(--text-secondary)]">{req.assignee.name}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {req.dueDate && (
                        <div className="flex items-center gap-1 text-[11px] text-[var(--text-tertiary)]">
                          <Calendar size={12} />
                          <span>{new Date(req.dueDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                        </div>
                      )}
                      <ChevronRight size={14} className="text-[var(--text-tertiary)] group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Create Request Modal */}
        <GModal
          open={createModalOpen}
          onClose={() => setCreateModalOpen(false)}
          title="New Service Request"
          maxWidth={560}
        >
          <form onSubmit={handleCreateRequest} className="flex flex-col gap-4 py-2">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Target Department *
              </label>
              <div className="fw fw--surface2">
              <select
                value={toDeptId}
                onChange={(e) => setToDeptId(e.target.value)}
                required
                className="w-full px-3 py-2 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-xl text-xs text-[var(--text-primary)] focus:outline-none"
              >
                <option value="">Select target department...</option>
                {departments
                  .filter((d) => d.id !== user?.departmentId || isExec)
                  .map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name}
                    </option>
                  ))}
              </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Request Title *
              </label>
              <div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}><input
                type="text"
                value={reqTitle}
                onChange={(e) => setReqTitle(e.target.value)}
                placeholder="e.g. Design app preview banner for social launch"
                required
                className="w-full px-3 py-2 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-xl text-xs text-[var(--text-primary)] focus:outline-none"
              /></div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Priority
                </label>
                <div className="fw fw--surface2">
                <select
                  value={reqPriority}
                  onChange={(e) => setReqPriority(e.target.value as any)}
                  className="w-full px-3 py-2 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-xl text-xs text-[var(--text-primary)] focus:outline-none"
                >
                  <option value="LOW">Low</option>
                  <option value="NORMAL">Normal</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent (Red Alert)</option>
                </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                  Required Due Date
                </label>
                <GDatePicker
                  value={reqDueDate}
                  onChange={setReqDueDate}
                  placeholder="Select deadline"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Detailed Description & Requirements *
              </label>
              <div className="fw fw--surface2">
                <textarea
                  value={reqDesc}
                  onChange={(e) => setReqDesc(e.target.value)}
                  rows={4}
                  placeholder="Explain what deliverables are needed, dimensions, formats, context, or references..."
                  required
                  className="w-full px-3 py-2 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-xl text-xs text-[var(--text-primary)] focus:outline-none resize-y"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex items-center gap-1.5 px-4 py-2 bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 text-white font-medium text-xs rounded-xl shadow-md transition-all"
              >
                {isSubmitting ? 'Submitting...' : 'Submit Request'}
              </button>
            </div>
          </form>
        </GModal>

        {/* Request Detail & Management Modal */}
        {selectedRequest && (
          <GModal
            open={detailModalOpen}
            onClose={() => setDetailModalOpen(false)}
            title={`#SR-${String(selectedRequest.number).padStart(4, '0')}: ${selectedRequest.title}`}
            maxWidth={680}
          >
            <div className="flex flex-col gap-5 py-2">
              {/* Header meta */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-[var(--bg-surface-2)]/60 rounded-xl border border-[var(--border)]">
                <div className="flex items-center gap-2">
                  <span
                    className="px-2.5 py-1 rounded-lg text-xs font-bold text-white shadow-sm"
                    style={{ backgroundColor: selectedRequest.fromDepartment.color }}
                  >
                    {selectedRequest.fromDepartment.name}
                  </span>
                  <ArrowRight size={14} className="text-[var(--text-tertiary)]" />
                  <span
                    className="px-2.5 py-1 rounded-lg text-xs font-bold text-white shadow-sm"
                    style={{ backgroundColor: selectedRequest.toDepartment.color }}
                  >
                    {selectedRequest.toDepartment.name}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-full border ${
                      PRIORITY_BADGES[selectedRequest.priority]?.bg
                    } ${PRIORITY_BADGES[selectedRequest.priority]?.color} ${
                      PRIORITY_BADGES[selectedRequest.priority]?.border
                    }`}
                  >
                    Priority: {PRIORITY_BADGES[selectedRequest.priority]?.label}
                  </span>

                  <span
                    className={`text-xs font-bold px-2.5 py-1 rounded-full border ${
                      STATUS_CONFIG[selectedRequest.status]?.bg
                    } ${STATUS_CONFIG[selectedRequest.status]?.color}`}
                  >
                    {STATUS_CONFIG[selectedRequest.status]?.label}
                  </span>
                </div>
              </div>

              {/* People & Dates Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 bg-[var(--bg-surface-2)]/40 rounded-xl border border-[var(--border)]/60">
                  <span className="text-[10px] uppercase font-bold text-[var(--text-tertiary)]">Requester</span>
                  <div className="flex items-center gap-2 mt-1.5">
                    <GAvatar
                      name={selectedRequest.requester.name}
                      src={selectedRequest.requester.avatarUrl || undefined}
                      size="sm"
                    />
                    <div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">{selectedRequest.requester.name}</p>
                      <p className="text-[10px] text-[var(--text-tertiary)] capitalize">{selectedRequest.requester.role}</p>
                    </div>
                  </div>
                </div>

                <div className="p-3 bg-[var(--bg-surface-2)]/40 rounded-xl border border-[var(--border)]/60">
                  <span className="text-[10px] uppercase font-bold text-[var(--text-tertiary)]">Assignee</span>
                  {selectedRequest.assignee ? (
                    <div className="flex items-center gap-2 mt-1.5">
                      <GAvatar
                        name={selectedRequest.assignee.name}
                        src={selectedRequest.assignee.avatarUrl || undefined}
                        size="sm"
                      />
                      <div>
                        <p className="text-xs font-semibold text-[var(--text-primary)]">{selectedRequest.assignee.name}</p>
                        <p className="text-[10px] text-[var(--text-tertiary)] capitalize">{selectedRequest.assignee.role}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-[var(--text-tertiary)] mt-2 italic">Unassigned</div>
                  )}
                </div>

                <div className="p-3 bg-[var(--bg-surface-2)]/40 rounded-xl border border-[var(--border)]/60">
                  <span className="text-[10px] uppercase font-bold text-[var(--text-tertiary)]">Due Date</span>
                  <div className="flex items-center gap-1.5 mt-2 text-xs font-semibold text-[var(--text-primary)]">
                    <Calendar size={14} className="text-[var(--text-tertiary)]" />
                    <span>
                      {selectedRequest.dueDate
                        ? new Date(selectedRequest.dueDate).toLocaleDateString(undefined, {
                            dateStyle: 'medium',
                          })
                        : 'No deadline specified'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Description */}
              <div className="flex flex-col gap-1.5">
                <h4 className="text-xs font-bold text-[var(--text-tertiary)] uppercase tracking-wider">
                  Request Details & Deliverables
                </h4>
                <div className="p-4 rounded-xl bg-[var(--bg-surface-2)]/40 border border-[var(--border)] text-xs text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
                  {selectedRequest.description}
                </div>
              </div>

              {/* Resolution Notes (if any) */}
              {selectedRequest.resolutionNotes && (
                <div className="flex flex-col gap-1.5">
                  <h4 className="text-xs font-bold text-emerald-500 uppercase tracking-wider flex items-center gap-1.5">
                    <CheckCircle size={13} />
                    <span>Resolution / Fulfillment Notes</span>
                  </h4>
                  <div className="p-3.5 rounded-xl bg-emerald-500/5 border border-emerald-500/20 text-xs text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
                    {selectedRequest.resolutionNotes}
                  </div>
                </div>
              )}

              {/* Department Leader / Target Member Actions */}
              {isTargetDeptMember && (
                <div className="flex flex-col gap-3 p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border)]">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
                      Department Actions
                    </h4>
                    <span className="text-[10px] text-[var(--text-tertiary)]">Manage & assign request</span>
                  </div>

                  {/* Assign to member */}
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap">
                      Assign Member:
                    </label>
                    <div className="fw fw--fill fw--surface2">
                    <select
                      value={selectedRequest.assigneeId || ''}
                      onChange={(e) => handleAssignUser(e.target.value)}
                      aria-label="Assign request to team member"
                      className="flex-1 px-3 py-1.5 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-xl text-xs text-[var(--text-primary)] focus:outline-none"
                    >
                      <option value="">Unassigned</option>
                      {targetDeptMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} ({m.role})
                        </option>
                      ))}
                    </select>
                    </div>
                  </div>

                  {/* Status transition buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border)]/50">
                    {selectedRequest.status === 'PENDING' && (
                      <button
                        onClick={() => handleUpdateStatus('ACCEPTED')}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border border-blue-500/20 rounded-xl text-xs font-semibold transition-all"
                      >
                        <Check size={13} /> Accept Request
                      </button>
                    )}

                    {(selectedRequest.status === 'ACCEPTED' || selectedRequest.status === 'PENDING') && (
                      <button
                        onClick={() => handleUpdateStatus('IN_PROGRESS')}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-500/10 hover:bg-purple-500/20 text-purple-400 border border-purple-500/20 rounded-xl text-xs font-semibold transition-all"
                      >
                        <RotateCcw size={13} /> Start In Progress
                      </button>
                    )}

                    {selectedRequest.status !== 'COMPLETED' && selectedRequest.status !== 'REJECTED' && (
                      <button
                        onClick={() => setResolutionPromptOpen(true)}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/20 rounded-xl text-xs font-semibold transition-all"
                      >
                        <CheckCircle size={13} /> Mark Completed
                      </button>
                    )}

                    {selectedRequest.status !== 'COMPLETED' && selectedRequest.status !== 'REJECTED' && (
                      <button
                        onClick={() => setRejectPromptOpen(true)}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 rounded-xl text-xs font-semibold transition-all"
                      >
                        <XCircle size={13} /> Decline / Reject
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Complete Resolution Prompt */}
              <AnimatePresence>
                {resolutionPromptOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex flex-col gap-2"
                  >
                    <span className="text-xs font-bold text-emerald-400">Add resolution details / deliverables link:</span>
                    <div className="fw">
                      <textarea
                        value={resolutionNotes}
                        onChange={(e) => setResolutionNotes(e.target.value)}
                        placeholder="e.g. Completed banner files uploaded to drive: https://... or attached below."
                        rows={2}
                        className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl text-xs text-[var(--text-primary)] focus:outline-none"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => setResolutionPromptOpen(false)}
                        className="px-3 py-1 text-xs text-[var(--text-secondary)]"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => handleUpdateStatus('COMPLETED', resolutionNotes)}
                        className="px-3 py-1 bg-emerald-500 text-white rounded-lg text-xs font-semibold"
                      >
                        Confirm & Complete
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Reject Prompt */}
              <AnimatePresence>
                {rejectPromptOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl flex flex-col gap-2"
                  >
                    <span className="text-xs font-bold text-rose-400">Reason for declining:</span>
                    <div className="fw">
                      <textarea
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="e.g. Scope outside our department's current bandwidth or timeline."
                        rows={2}
                        className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border)] rounded-xl text-xs text-[var(--text-primary)] focus:outline-none"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => setRejectPromptOpen(false)}
                        className="px-3 py-1 text-xs text-[var(--text-secondary)]"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => handleUpdateStatus('REJECTED', rejectReason)}
                        className="px-3 py-1 bg-rose-500 text-white rounded-lg text-xs font-semibold"
                      >
                        Confirm Decline
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Delete button for requester / admin */}
              {isOwner && (
                <div className="flex justify-end pt-2 border-t border-[var(--border)]">
                  <button
                    onClick={handleDeleteRequest}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-400 hover:bg-rose-500/10 rounded-xl transition-all"
                  >
                    <Trash2 size={13} />
                    <span>Delete Request</span>
                  </button>
                </div>
              )}
            </div>
          </GModal>
        )}
      </div>
    </PageShell>
  );
}

