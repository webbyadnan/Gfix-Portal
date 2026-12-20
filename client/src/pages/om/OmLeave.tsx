import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GAvatar } from '../../components/ui/GAvatar';
import { GBadge } from '../../components/ui/GBadge';
import { GEmptyState } from '../../components/ui/GEmptyState';
import { OmLeaveSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { leaveApi, type LeaveRequest } from '../../api/leave';
import {
  Calendar, Check, X, ChevronDown, ChevronUp, Clock, XCircle, FileSpreadsheet, User, CheckCircle2, UserX
} from 'lucide-react';
import PageShell from '../../components/layout/PageShell';
import {
  LeaveStatCard,
  LeaveStatusBadge,
  LeaveTypeBadge,
  LeaveDurationBadge,
} from '../../components/leave/LeaveComponents';
import { Button } from '../../components/ui/button';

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

  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<string | null>(null);

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // Query OM Leaves
  const { data: leaves, isLoading, error } = useQuery({
    queryKey: ['om', 'leave', activeTab, selectedMonth],
    queryFn: async () => {
      if (activeTab === 'PENDING') {
        return leaveApi.getOmLeaves({ status: 'PENDING' });
      } else {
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

  // Calculate Organization Leave Metrics
  const metrics = useMemo(() => {
    if (!leaves) return { pendingCount: 0, approvedCount: 0, rejectedCount: 0, onLeaveTodayCount: 0 };
    
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    let todayOnLeave = 0;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (const l of leaves) {
      if (l.status === 'PENDING') pending++;
      if (l.status === 'APPROVED') {
        approved++;
        const s = new Date(l.startDate);
        const e = new Date(l.endDate);
        s.setHours(0, 0, 0, 0);
        e.setHours(0, 0, 0, 0);
        if (s <= today && today <= e) todayOnLeave++;
      }
      if (l.status === 'REJECTED') rejected++;
    }

    return { pendingCount: pending, approvedCount: approved, rejectedCount: rejected, onLeaveTodayCount: todayOnLeave };
  }, [leaves]);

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
    <PageShell title="Operations Manager Leave Portal">
      <div className="leave-page-wrapper">

        {/* Page Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Operations Leave Portal
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Manage organization-wide time-off approvals, inspect leave logs, and export reports.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/om/reports')}
            className="flex items-center gap-2 text-xs"
          >
            <FileSpreadsheet size={14} /> Export Reports
          </Button>
        </div>

        {/* Stat Overview Metrics */}
        <div className="leave-stat-grid">
          <LeaveStatCard
            label="Pending Approvals"
            value={metrics.pendingCount}
            icon={Clock}
            meta="Awaiting OM review"
            accentColor={metrics.pendingCount > 0 ? 'var(--warning)' : undefined}
          />
          <LeaveStatCard
            label="On Leave Today"
            value={metrics.onLeaveTodayCount}
            icon={UserX}
            meta="Company-wide active absences"
            accentColor={metrics.onLeaveTodayCount > 0 ? 'var(--accent)' : undefined}
          />
          <LeaveStatCard
            label="Approved Logs"
            value={metrics.approvedCount}
            icon={CheckCircle2}
            meta="Approved in current view"
            accentColor="var(--success)"
          />
          <LeaveStatCard
            label="Rejected Logs"
            value={metrics.rejectedCount}
            icon={XCircle}
            meta="Rejected in current view"
            accentColor={metrics.rejectedCount > 0 ? 'var(--danger)' : undefined}
          />
        </div>

        {/* Filter Bar & Tabs */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pt-2 border-b border-[var(--border)] pb-4">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border)]">
            <button
              className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'PENDING'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs border border-[var(--border)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              onClick={() => setActiveTab('PENDING')}
            >
              Pending Requests
            </button>
            <button
              className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                activeTab === 'HISTORY'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs border border-[var(--border)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              onClick={() => setActiveTab('HISTORY')}
            >
              History Logs
            </button>
          </div>

          {activeTab === 'HISTORY' && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">Month:</span>
              <div className="fw"><input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-md px-3 py-1 text-xs text-[var(--text-primary)] font-mono focus:outline-none"
              /></div>
            </div>
          )}
        </div>

        {/* Request List / Loading / Empty State */}
        {isLoading ? (
          <OmLeaveSkeleton />
        ) : error ? (
          <div className="p-4 bg-[var(--danger-muted)] text-[var(--danger)] border border-red-500/30 rounded-lg text-xs flex items-center gap-2">
            <XCircle size={16} />
            <span>Failed to load leave requests. Please try refreshing.</span>
          </div>
        ) : !leaves || leaves.length === 0 ? (
          <GEmptyState
            icon={activeTab === 'PENDING' ? Clock : Calendar}
            title={activeTab === 'PENDING' ? "No pending leave requests" : "No past leave records"}
            description={
              activeTab === 'PENDING'
                ? "No pending leave requests. All catch-up requests processed!"
                : "No leave records found for the selected month."
            }
          />
        ) : (
          <div className="space-y-4">
            {leaves.map((leave: any) => {
              const isExpanded = expandedIds[leave.id];
              const isRejecting = rejectingId === leave.id;
              const departmentName = leave.user?.department?.name || 'No Department';
              const userRole = leave.user?.role || 'TEAM';
              const userAvatar = leave.user?.avatarUrl;
              const userName = leave.user?.name || 'Unknown User';

              const truncatedReason =
                leave.reason.length > 140 && !isExpanded
                  ? `${leave.reason.substring(0, 140)}...`
                  : leave.reason;

              return (
                <div key={leave.id} className="leave-request-card">
                  
                  {/* Card Top Row */}
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    
                    {/* User Identity */}
                    <div className="flex items-center gap-3">
                      <GAvatar size="md" name={userName} src={userAvatar} />
                      <div className="flex flex-col gap-1">
                        <span className="font-semibold text-sm text-[var(--text-primary)]">{userName}</span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <GBadge variant="accent">{departmentName}</GBadge>
                          <GBadge variant="mono">{userRole}</GBadge>
                        </div>
                      </div>
                    </div>

                    {/* Type & Status Badges */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <LeaveTypeBadge type={leave.type} />
                      <LeaveStatusBadge status={leave.status} />
                      <LeaveDurationBadge startDate={leave.startDate} endDate={leave.endDate} />
                    </div>
                  </div>

                  {/* Leave Details & Reason */}
                  <div className="space-y-2 pt-2 border-t border-[var(--border)]">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                      <Calendar size={13} className="text-[var(--text-secondary)]" />
                      <span className="font-mono">{new Date(leave.startDate).toLocaleDateString()}</span>
                      <span className="text-[var(--text-tertiary)]">→</span>
                      <span className="font-mono">{new Date(leave.endDate).toLocaleDateString()}</span>
                    </div>

                    <div className="text-xs text-[var(--text-secondary)] leading-relaxed break-words">
                      {truncatedReason}
                      {leave.reason.length > 140 && (
                        <button
                          onClick={() => toggleExpand(leave.id)}
                          className="text-[var(--accent)] hover:underline font-semibold ml-2 inline-flex items-center gap-0.5"
                        >
                          {isExpanded ? <>Show less <ChevronUp size={12} /></> : <>Show more <ChevronDown size={12} /></>}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Actions / Status Reviewer Details */}
                  <div className="flex justify-between items-center pt-2 border-t border-[var(--border)]">
                    <div className="text-[11px] font-mono text-[var(--text-tertiary)]">
                      Submitted: {new Date(leave.createdAt).toLocaleDateString()}
                    </div>

                    {activeTab === 'PENDING' ? (
                      !isRejecting ? (
                        <div className="flex gap-2">
                          <button
                            disabled={isSubmitting !== null}
                            onClick={() => handleApprove(leave.id)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--success)] bg-transparent text-[var(--success)] hover:bg-[var(--success-muted)] text-xs font-semibold transition-all cursor-pointer"
                          >
                            <Check size={14} /> Approve
                          </button>
                          <button
                            disabled={isSubmitting !== null}
                            onClick={() => {
                              setRejectingId(leave.id);
                              setRejectNote('');
                            }}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--danger)] bg-transparent text-[var(--danger)] hover:bg-[var(--danger-muted)] text-xs font-semibold transition-all cursor-pointer"
                          >
                            <X size={14} /> Reject
                          </button>
                        </div>
                      ) : null
                    ) : (
                      <div className="flex flex-col items-end gap-0.5">
                        {leave.reviewer && (
                          <span className="text-[11px] text-[var(--text-secondary)]">
                            Reviewed by: <strong className="text-[var(--text-primary)]">{leave.reviewer.name}</strong>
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

                  {/* Inline Rejection Drawer */}
                  {isRejecting && (
                    <div className="mt-2 p-3 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg flex flex-col gap-2">
                      <label className="text-xs font-semibold text-[var(--text-secondary)]">
                        State rejection reason for applicant (optional):
                      </label>
                      <div className="flex gap-2 flex-wrap">
                        <div className="fw flex-1 min-w-0" style={{ '--dl': '-2s' } as React.CSSProperties}><input
                          type="text"
                          value={rejectNote}
                          onChange={(e) => setRejectNote(e.target.value)}
                          placeholder="Rejection note..."
                          className="flex-1 bg-[var(--bg-surface)] border border-[var(--border)] rounded-md px-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none"
                        /></div>
                        <button
                          disabled={isSubmitting !== null}
                          onClick={() => handleRejectSubmit(leave.id)}
                          className="px-3 py-1.5 rounded-md bg-[var(--danger)] text-white hover:bg-red-700 text-xs font-semibold cursor-pointer"
                        >
                          Confirm Reject
                        </button>
                        <button
                          disabled={isSubmitting !== null}
                          onClick={() => {
                            setRejectingId(null);
                            setRejectNote('');
                          }}
                          className="px-3 py-1.5 rounded-md border border-[var(--border)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-2)] text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Rejection Note display in history */}
                  {activeTab === 'HISTORY' && leave.status === 'REJECTED' && leave.reviewNote && (
                    <div className="mt-2 p-3 bg-[var(--danger-muted)] border border-red-500/20 rounded-md text-xs text-[var(--danger)]">
                      <strong className="block mb-0.5">Rejection Reason:</strong> {leave.reviewNote}
                    </div>
                  )}

                </div>
              );
            })}
          </div>
        )}
      </div>
    </PageShell>
  );
}
