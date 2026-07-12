import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { GCard } from '../../components/ui/GCard';
import { GAvatar } from '../../components/ui/GAvatar';
import { GBadge } from '../../components/ui/GBadge';
import { GEmptyState } from '../../components/ui/GEmptyState';
import { GSpinner } from '../../components/ui/GSpinner';
import { useToast } from '../../components/ui/Toast';
import { leaveApi } from '../../api/leave';
import {
  Calendar, Check, X, ChevronDown, ChevronUp, Clock, XCircle
} from 'lucide-react';

export default function OmLeave() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<'PENDING' | 'HISTORY'>('PENDING');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const d = new Date();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `${d.getFullYear()}-${mm}`;
  });

  // Rejection note state per leave ID
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<string | null>(null);

  // Expanded status for reason description per leave ID
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // Query OM Leaves
  const { data: leaves, isLoading, error } = useQuery({
    queryKey: ['om', 'leave', activeTab, selectedMonth],
    queryFn: async () => {
      if (activeTab === 'PENDING') {
        return leaveApi.getOmLeaves({ status: 'PENDING' });
      } else {
        // Fetch both APPROVED and REJECTED
        const [approved, rejected] = await Promise.all([
          leaveApi.getOmLeaves({ status: 'APPROVED', month: selectedMonth }),
          leaveApi.getOmLeaves({ status: 'REJECTED', month: selectedMonth }),
        ]);
        return [...approved, ...rejected].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
      }
    },
  });

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleApprove = async (id: string) => {
    setIsSubmitting(id);
    try {
      await leaveApi.approveOmLeave(id);
      toast.success('Leave request approved successfully!');
      qc.invalidateQueries({ queryKey: ['om', 'leave'] });
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to approve leave request');
    } finally {
      setIsSubmitting(null);
    }
  };

  const handleRejectSubmit = async (id: string) => {
    setIsSubmitting(id);
    try {
      await leaveApi.rejectOmLeave(id, rejectNote.trim() || undefined);
      toast.success('Leave request rejected.');
      setRejectingId(null);
      setRejectNote('');
      qc.invalidateQueries({ queryKey: ['om', 'leave'] });
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to reject leave request');
    } finally {
      setIsSubmitting(null);
    }
  };

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Operations Manager Leave Portal" />
        <main className="page-area">
          <div className="flex flex-col gap-6 max-w-5xl mx-auto w-full">
            
            {/* Page Header */}
            <div className="flex items-center justify-between">
              <div>
                <h1 className="page-title text-2xl font-bold tracking-tight text-[var(--text-primary)]">Leave Request Approvals</h1>
                <p className="page-subtitle text-sm text-[var(--text-secondary)] mt-1">
                  Manage organization-wide leave requests and view historical logs.
                </p>
              </div>
              <button
                className="tasks-btn tasks-btn--ghost text-xs"
                style={{ width: 'auto', height: 32 }}
                onClick={() => navigate('/om/reports')}
              >
                Export Report
              </button>
            </div>

            {/* Filter / Tabs Row */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-[var(--border)] pb-4">
              <div className="tab-bar border-none p-0 flex gap-2">
                <button
                  className={`tab-btn px-4 py-2 text-sm font-medium rounded-lg transition-all ${
                    activeTab === 'PENDING'
                      ? 'bg-[var(--accent)] text-white font-semibold'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]'
                  }`}
                  onClick={() => setActiveTab('PENDING')}
                >
                  Pending Requests
                </button>
                <button
                  className={`tab-btn px-4 py-2 text-sm font-medium rounded-lg transition-all ${
                    activeTab === 'HISTORY'
                      ? 'bg-[var(--accent)] text-white font-semibold'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)]'
                  }`}
                  onClick={() => setActiveTab('HISTORY')}
                >
                  History
                </button>
              </div>

              {activeTab === 'HISTORY' && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">Month Filter:</span>
                  <input
                    type="month"
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-md px-3 py-1.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              )}
            </div>

            {/* Loading / Error States */}
            {isLoading ? (
              <div className="flex justify-center items-center py-20">
                <GSpinner size="lg" />
              </div>
            ) : error ? (
              <div className="p-4 bg-red-950/20 text-red-400 border border-red-900/50 rounded-lg text-sm flex items-center gap-2">
                <XCircle size={16} />
                <span>Failed to load leave requests. Please try again.</span>
              </div>
            ) : !leaves || leaves.length === 0 ? (
              <GEmptyState
                icon={activeTab === 'PENDING' ? Clock : Calendar}
                title={activeTab === 'PENDING' ? "No pending leave requests" : "No past leave records"}
                description={
                  activeTab === 'PENDING'
                    ? "No pending leave requests. All caught up!"
                    : "No leave records found for the selected month."
                }
              />
            ) : (
              <div className="flex flex-col gap-4">
                {leaves.map((leave: any) => {
                  const isExpanded = expandedIds[leave.id];
                  const isRejecting = rejectingId === leave.id;
                  const departmentName = leave.user?.department?.name || 'No Department';
                  const userRole = leave.user?.role || 'TEAM';
                  const userAvatar = leave.user?.avatarUrl;
                  const userName = leave.user?.name || 'Unknown User';

                  // Truncate reason unless expanded
                  const truncatedReason =
                    leave.reason.length > 120 && !isExpanded
                      ? `${leave.reason.substring(0, 120)}...`
                      : leave.reason;

                  return (
                    <GCard key={leave.id} className="flex flex-col gap-4 p-5">
                      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                        
                        {/* Left Section: User Info */}
                        <div className="flex items-center gap-3">
                          <GAvatar size="md" name={userName} src={userAvatar} />
                          <div className="flex flex-col gap-1">
                            <span className="font-semibold text-base text-[var(--text-primary)]">{userName}</span>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <GBadge variant="accent">{departmentName}</GBadge>
                              <GBadge variant="mono">{userRole}</GBadge>
                            </div>
                          </div>
                        </div>

                        {/* Middle Section: Leave Details */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[var(--text-primary)] text-sm uppercase tracking-wide">
                              {leave.type} Leave
                            </span>
                            <span className="text-[var(--text-tertiary)]">•</span>
                            <span className="text-xs font-mono text-[var(--text-secondary)]">
                              {new Date(leave.startDate).toLocaleDateString()} to {new Date(leave.endDate).toLocaleDateString()}
                            </span>
                          </div>
                          <div className="text-sm text-[var(--text-secondary)] mt-1.5 break-words">
                            {truncatedReason}
                            {leave.reason.length > 120 && (
                              <button
                                onClick={() => toggleExpand(leave.id)}
                                className="text-[var(--accent)] hover:underline font-medium ml-2 inline-flex items-center gap-0.5"
                              >
                                {isExpanded ? (
                                  <>Show less <ChevronUp size={12} /></>
                                ) : (
                                  <>Show more <ChevronDown size={12} /></>
                                )}
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Right Section: Actions / Status */}
                        <div className="flex items-center gap-2 self-stretch md:self-auto justify-end">
                          {activeTab === 'PENDING' ? (
                            !isRejecting ? (
                              <div className="flex gap-2">
                                <button
                                  disabled={isSubmitting !== null}
                                  onClick={() => handleApprove(leave.id)}
                                  className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--success)] bg-transparent text-[var(--success)] hover:bg-[var(--success-muted)] text-sm font-semibold transition-all cursor-pointer"
                                >
                                  <Check size={14} /> Approve
                                </button>
                                <button
                                  disabled={isSubmitting !== null}
                                  onClick={() => {
                                    setRejectingId(leave.id);
                                    setRejectNote('');
                                  }}
                                  className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--danger)] bg-transparent text-[var(--danger)] hover:bg-[var(--danger-muted)] text-sm font-semibold transition-all cursor-pointer"
                                >
                                  <X size={14} /> Reject
                                </button>
                              </div>
                            ) : null
                          ) : (
                            <div className="flex flex-col items-end gap-1">
                              <GBadge variant={leave.status === 'APPROVED' ? 'success' : 'danger'} size="md">
                                {leave.status === 'APPROVED' ? 'Approved' : 'Rejected'}
                              </GBadge>
                              {leave.reviewer && (
                                <span className="text-[11px] text-[var(--text-tertiary)]">
                                  By: {leave.reviewer.name}
                                </span>
                              )}
                              {leave.reviewedAt && (
                                <span className="text-[10px] font-mono text-[var(--text-tertiary)]">
                                  {new Date(leave.reviewedAt).toLocaleDateString()}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Inline Reject note input */}
                      {isRejecting && (
                        <div className="mt-2 pt-3 border-t border-[var(--border)] flex flex-col gap-3">
                          <label className="text-xs font-semibold text-[var(--text-secondary)]">
                            Provide a rejection note (optional):
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={rejectNote}
                              onChange={(e) => setRejectNote(e.target.value)}
                              placeholder="Reason for rejection..."
                              className="flex-1 bg-[var(--bg-base)] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
                            />
                            <button
                              disabled={isSubmitting !== null}
                              onClick={() => handleRejectSubmit(leave.id)}
                              className="px-4 py-2 rounded-lg bg-[var(--danger)] text-white hover:bg-[var(--danger-hover)] text-sm font-semibold cursor-pointer"
                            >
                              Confirm Reject
                            </button>
                            <button
                              disabled={isSubmitting !== null}
                              onClick={() => {
                                setRejectingId(null);
                                setRejectNote('');
                              }}
                              className="px-4 py-2 rounded-lg border border-[var(--border)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)] text-sm font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Reviewed Reject Note Display in History */}
                      {activeTab === 'HISTORY' && leave.status === 'REJECTED' && leave.reviewNote && (
                        <div className="mt-2 p-3 bg-red-950/10 border border-red-900/30 rounded-lg text-sm text-red-300">
                          <strong className="text-red-400">Rejection Note:</strong> {leave.reviewNote}
                        </div>
                      )}
                    </GCard>
                  );
                })}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
