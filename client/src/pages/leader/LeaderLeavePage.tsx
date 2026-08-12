import { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/ui/button';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { leaveApi, type LeaveStatus } from '../../api/leave';
import { Calendar, Check, X, Clock, Users, User, ShieldAlert, History, MessageSquare } from 'lucide-react';
import { Textarea } from '../../components/ui/textarea';
import PageShell from '../../components/layout/PageShell';
import TeamLeavePage from '../team/TeamLeavePage';
import {
  LeaveStatCard,
  LeaveStatusBadge,
  LeaveTypeBadge,
  LeaveDurationBadge,
} from '../../components/leave/LeaveComponents';
import { useNavigate } from 'react-router-dom';

export default function LeaderLeavePage() {
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'APPROVALS' | 'MY_LEAVE'>('APPROVALS');
  const [statusFilter, setStatusFilter] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'>('PENDING');
  
  const [reviewNote, setReviewNote] = useState<Record<string, string>>({});
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [isUpdating, setIsUpdating] = useState<string | null>(null);

  const { data: leaves, isLoading } = useQuery({
    queryKey: ['leave', 'department'],
    queryFn: leaveApi.getDepartmentLeaves,
  });

  // Calculate metrics for department leaves
  const { pendingCount, approvedCount, onLeaveTodayCount } = useMemo(() => {
    if (!leaves) return { pendingCount: 0, approvedCount: 0, onLeaveTodayCount: 0 };
    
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
        if (s <= today && today <= e) {
          todayOnLeave++;
        }
      }
    }

    return { pendingCount: pending, approvedCount: approved, onLeaveTodayCount: todayOnLeave };
  }, [leaves]);

  // Filter department leaves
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
      setRejectingId(null);
      qc.invalidateQueries({ queryKey: ['leave', 'department'] });
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update leave request');
    } finally {
      setIsUpdating(null);
    }
  };

  if (activeTab === 'MY_LEAVE') {
    return (
      <div>
        <div className="max-w-5xl mx-auto w-full px-4 pt-4">
          <div className="flex gap-2 p-1 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-xl w-fit mb-4">
            <button
              onClick={() => setActiveTab('APPROVALS')}
              className="px-4 py-2 text-xs font-semibold rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all"
            >
              Department Approvals
            </button>
            <button
              onClick={() => setActiveTab('MY_LEAVE')}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs border border-[var(--border)] transition-all"
            >
              My Personal Leave
            </button>
          </div>
        </div>
        <TeamLeavePage />
      </div>
    );
  }

  return (
    <PageShell title="Department Leave Approvals">
      <div className="leave-page-wrapper">
        
        {/* Top Header & Tab Navigation */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">Department Leave Approvals</h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Review and manage time-off requests from your team members.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex gap-1 p-1 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-xl">
              <button
                onClick={() => setActiveTab('APPROVALS')}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs border border-[var(--border)] transition-all"
              >
                Team Approvals
              </button>
              <button
                onClick={() => setActiveTab('MY_LEAVE')}
                className="px-4 py-2 text-xs font-semibold rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all"
              >
                My Personal PTO
              </button>
            </div>

            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-xs"
              onClick={() => navigate('/leader/leave/history')}
            >
              <History size={14} /> Full History
            </Button>
          </div>
        </div>

        {/* Manager Summary Metrics */}
        <div className="leave-stat-grid">
          <LeaveStatCard
            label="Pending Approvals"
            value={pendingCount}
            icon={Clock}
            meta="Requires action from you"
            accentColor={pendingCount > 0 ? 'var(--warning)' : undefined}
          />
          <LeaveStatCard
            label="On Leave Today"
            value={onLeaveTodayCount}
            icon={User}
            meta="Active team absences today"
            accentColor={onLeaveTodayCount > 0 ? 'var(--accent)' : undefined}
          />
          <LeaveStatCard
            label="Approved Requests"
            value={approvedCount}
            icon={Check}
            meta="Total approved requests"
            accentColor="var(--success)"
          />
          <LeaveStatCard
            label="Total Requests"
            value={leaves?.length || 0}
            icon={Users}
            meta="All department leave entries"
          />
        </div>

        {/* Filter Bar */}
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
                {st === 'ALL' ? 'All Statuses' : st.charAt(0) + st.slice(1).toLowerCase()}
              </button>
            ))}
          </div>

          <span className="text-xs font-mono text-[var(--text-tertiary)]">
            Showing {filteredLeaves.length} request{filteredLeaves.length === 1 ? '' : 's'}
          </span>
        </div>

        {/* Leave Requests List */}
        {isLoading ? (
          <TableSkeleton />
        ) : filteredLeaves.length === 0 ? (
          <div className="p-12 text-center flex flex-col items-center bg-[var(--bg-surface)] rounded-lg border border-[var(--border)]">
            <Calendar className="w-10 h-10 text-[var(--text-tertiary)] mb-3" />
            <h3 className="text-base font-semibold text-[var(--text-primary)]">No requests found</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-sm">
              {statusFilter === 'PENDING'
                ? 'All caught up! There are no pending leave requests awaiting approval.'
                : `No leave requests matching filter "${statusFilter.toLowerCase()}".`}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredLeaves.map((leave) => {
              const isRejecting = rejectingId === leave.id;
              const userName = leave.user?.name || 'Team Member';
              const userAvatar = leave.user?.avatarUrl;

              return (
                <div key={leave.id} className="leave-request-card">
                  {/* Row Top Header */}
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
                        <div className="font-semibold text-sm text-[var(--text-primary)]">{userName}</div>
                        <div className="text-xs text-[var(--text-tertiary)]">Department Request</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <LeaveTypeBadge type={leave.type} />
                      <LeaveStatusBadge status={leave.status} />
                      <LeaveDurationBadge startDate={leave.startDate} endDate={leave.endDate} />
                    </div>
                  </div>

                  {/* Body & Actions */}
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
                          <span className="font-semibold text-[var(--text-primary)] block mb-1">Review Note:</span>
                          {leave.reviewNote}
                        </div>
                      )}
                    </div>

                    {/* Action Controls for Approvers */}
                    {leave.status === 'PENDING' ? (
                      <div className="w-full lg:w-80 space-y-3 p-4 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg">
                        <div className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                          Review Action
                        </div>

                        <Textarea
                          placeholder="Optional review note..."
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
