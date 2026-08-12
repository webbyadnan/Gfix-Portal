import { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/ui/button';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { leaveApi, type LeaveStatus } from '../../api/leave';
import { Calendar, User, Check, X, Clock, CheckCircle2, UserX, Building2 } from 'lucide-react';
import { Textarea } from '../../components/ui/textarea';
import PageShell from '../../components/layout/PageShell';
import {
  LeaveStatCard,
  LeaveStatusBadge,
  LeaveTypeBadge,
  LeaveDurationBadge,
} from '../../components/leave/LeaveComponents';

export default function CeoLeavePage() {
  const qc = useQueryClient();
  const toast = useToast();

  const [statusFilter, setStatusFilter] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'>('PENDING');
  const [reviewNote, setReviewNote] = useState<Record<string, string>>({});
  const [isUpdating, setIsUpdating] = useState<string | null>(null);

  const { data: leaves, isLoading } = useQuery({
    queryKey: ['leave', 'org'],
    queryFn: leaveApi.getOrgLeaves,
  });

  // Calculate executive metrics
  const metrics = useMemo(() => {
    if (!leaves) return { pendingCount: 0, approvedCount: 0, onLeaveTodayCount: 0, totalCount: 0 };
    
    let pending = 0;
    let approved = 0;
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
    }

    return {
      pendingCount: pending,
      approvedCount: approved,
      onLeaveTodayCount: todayOnLeave,
      totalCount: leaves.length,
    };
  }, [leaves]);

  const filteredLeaves = useMemo(() => {
    if (!leaves) return [];
    if (statusFilter === 'ALL') return leaves;
    return leaves.filter((l) => l.status === statusFilter);
  }, [leaves, statusFilter]);

  const handleUpdateStatus = async (id: string, status: LeaveStatus) => {
    setIsUpdating(id);
    try {
      await leaveApi.updateStatus(id, { status, reviewNote: reviewNote[id] });
      toast.success(`Leave request ${status.toLowerCase()} successfully!`);
      qc.invalidateQueries({ queryKey: ['leave', 'org'] });
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update request');
    } finally {
      setIsUpdating(null);
    }
  };

  return (
    <PageShell title="Executive Leave Overview">
      <div className="leave-page-wrapper">

        {/* Page Header */}
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">Company Leave Approvals</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Executive oversight of leave requests, absences, and approvals across all departments.
          </p>
        </div>

        {/* Executive Stat Overview */}
        <div className="leave-stat-grid">
          <LeaveStatCard
            label="Pending Approvals"
            value={metrics.pendingCount}
            icon={Clock}
            meta="Requests awaiting decision"
            accentColor={metrics.pendingCount > 0 ? 'var(--warning)' : undefined}
          />
          <LeaveStatCard
            label="On Leave Today"
            value={metrics.onLeaveTodayCount}
            icon={UserX}
            meta="Active absences company-wide"
            accentColor={metrics.onLeaveTodayCount > 0 ? 'var(--accent)' : undefined}
          />
          <LeaveStatCard
            label="Approved Requests"
            value={metrics.approvedCount}
            icon={CheckCircle2}
            meta="Total approved time off"
            accentColor="var(--success)"
          />
          <LeaveStatCard
            label="Total Submitted"
            value={metrics.totalCount}
            icon={Building2}
            meta="All organization records"
          />
        </div>

        {/* Filter Controls */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pt-2 border-b border-[var(--border)] pb-4">
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border)]">
            {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${
                  statusFilter === st
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs border border-[var(--border)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {st === 'ALL' ? 'All Requests' : st.charAt(0) + st.slice(1).toLowerCase()}
              </button>
            ))}
          </div>

          <span className="text-xs font-mono text-[var(--text-tertiary)]">
            Showing {filteredLeaves.length} record{filteredLeaves.length === 1 ? '' : 's'}
          </span>
        </div>

        {/* Leave Requests Cards */}
        {isLoading ? (
          <TableSkeleton />
        ) : filteredLeaves.length === 0 ? (
          <div className="p-12 text-center flex flex-col items-center bg-[var(--bg-surface)] rounded-lg border border-[var(--border)]">
            <Calendar className="w-10 h-10 text-[var(--text-tertiary)] mb-3" />
            <h3 className="text-base font-semibold text-[var(--text-primary)]">No requests found</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-sm">
              {statusFilter === 'PENDING'
                ? 'No pending leave requests. All organizational time-off requests are reviewed.'
                : `No leave requests matching status "${statusFilter.toLowerCase()}".`}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredLeaves.map((leave) => {
              const userName = leave.user?.name || 'Unknown User';
              const userAvatar = leave.user?.avatarUrl;

              return (
                <div key={leave.id} className="leave-request-card">
                  {/* Card Header Row */}
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 border-b border-[var(--border)]">
                    <div className="flex items-center gap-3">
                      {userAvatar ? (
                        <img src={userAvatar} alt={userName} className="w-9 h-9 rounded-full object-cover ring-1 ring-[var(--border)]" />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-[var(--bg-surface-2)] flex items-center justify-center text-xs font-semibold text-[var(--text-primary)] border border-[var(--border)]">
                          {userName.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                        </div>
                      )}
                      <div>
                        <span className="font-semibold text-sm text-[var(--text-primary)]">{userName}</span>
                        <div className="text-xs text-[var(--text-tertiary)]">Organization Leave Request</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <LeaveTypeBadge type={leave.type} />
                      <LeaveStatusBadge status={leave.status} />
                      <LeaveDurationBadge startDate={leave.startDate} endDate={leave.endDate} />
                    </div>
                  </div>

                  {/* Body & Decision Actions */}
                  <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
                    <div className="space-y-2 flex-1">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                        <Calendar size={14} className="text-[var(--text-secondary)]" />
                        <span className="font-mono">{new Date(leave.startDate).toLocaleDateString()}</span>
                        <span className="text-[var(--text-tertiary)]">→</span>
                        <span className="font-mono">{new Date(leave.endDate).toLocaleDateString()}</span>
                      </div>

                      <div className="p-3 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-md text-xs text-[var(--text-secondary)]">
                        <strong className="text-[var(--text-primary)] block mb-1">Reason:</strong>
                        {leave.reason}
                      </div>

                      {leave.reviewNote && (
                        <div className="p-3 bg-[var(--bg-base)] border border-[var(--border)] rounded-md text-xs text-[var(--text-secondary)]">
                          <span className="font-semibold text-[var(--text-primary)] block mb-1">Reviewer Note:</span>
                          {leave.reviewNote}
                        </div>
                      )}
                    </div>

                    {leave.status === 'PENDING' ? (
                      <div className="w-full lg:w-80 space-y-3 p-4 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg">
                        <div className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                          Executive Decision
                        </div>

                        <Textarea
                          placeholder="Add executive note (optional)..."
                          value={reviewNote[leave.id] || ''}
                          onChange={(e) => setReviewNote({ ...reviewNote, [leave.id]: e.target.value })}
                          rows={2}
                          className="bg-[var(--bg-surface)] text-xs"
                        />

                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            className="flex-1 text-xs border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:hover:bg-red-900/20"
                            onClick={() => handleUpdateStatus(leave.id, 'REJECTED')}
                            disabled={isUpdating === leave.id}
                          >
                            <X size={14} className="mr-1" /> Reject
                          </Button>
                          <Button
                            className="flex-1 text-xs bg-[var(--success)] hover:bg-emerald-700 text-white"
                            onClick={() => handleUpdateStatus(leave.id, 'APPROVED')}
                            disabled={isUpdating === leave.id}
                          >
                            <Check size={14} className="mr-1" /> Approve
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-right">
                        <div className="text-xs font-mono text-[var(--text-tertiary)]">
                          Reviewed on {new Date(leave.updatedAt).toLocaleDateString()}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

      </div>
    </PageShell>
  );
}
