import { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/ui/button';
import { Label } from '../../components/ui/label';
import { Textarea } from '../../components/ui/textarea';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { leaveApi, type CreateLeavePayload, type LeaveType } from '../../api/leave';
import { GDatePicker } from '../../components/ui/GDatePicker';
import { Calendar, Plus, Sun, Clock, CheckCircle2, AlertCircle, CalendarDays, Filter, X } from 'lucide-react';
import PageShell from '../../components/layout/PageShell';
import {
  LeaveStatCard,
  LeaveStatusBadge,
  LeaveTypeBadge,
  LeaveDurationBadge,
  LeaveTypeSelector,
  calculateWorkingDays,
} from '../../components/leave/LeaveComponents';

const TOTAL_ALLOWANCE_DAYS = 20;

export default function TeamLeavePage() {
  const qc = useQueryClient();
  const toast = useToast();

  const [showForm, setShowForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  
  const [formData, setFormData] = useState<CreateLeavePayload>({
    startDate: '',
    endDate: '',
    type: 'VACATION',
    reason: '',
  });

  const { data: leaves, isLoading } = useQuery({
    queryKey: ['leave', 'my'],
    queryFn: leaveApi.getMyLeaves,
  });

  // Calculate PTO allowance metrics
  const { usedDays, pendingCount, remainingDays } = useMemo(() => {
    if (!leaves) return { usedDays: 0, pendingCount: 0, remainingDays: TOTAL_ALLOWANCE_DAYS };
    
    let used = 0;
    let pending = 0;
    const currentYear = new Date().getFullYear();

    for (const l of leaves) {
      const lYear = new Date(l.startDate).getFullYear();
      if (lYear === currentYear) {
        const days = calculateWorkingDays(l.startDate, l.endDate);
        if (l.status === 'APPROVED') {
          used += days;
        } else if (l.status === 'PENDING') {
          pending += 1;
        }
      }
    }

    return {
      usedDays: used,
      pendingCount: pending,
      remainingDays: Math.max(0, TOTAL_ALLOWANCE_DAYS - used),
    };
  }, [leaves]);

  // Filtered leave list
  const filteredLeaves = useMemo(() => {
    if (!leaves) return [];
    if (statusFilter === 'ALL') return leaves;
    return leaves.filter((l) => l.status === statusFilter);
  }, [leaves, statusFilter]);

  // Live calculated duration for the form
  const formCalculatedDays = useMemo(() => {
    return calculateWorkingDays(formData.startDate, formData.endDate);
  }, [formData.startDate, formData.endDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.startDate || !formData.endDate || !formData.reason.trim()) {
      toast.error('Please fill in all required fields.');
      return;
    }

    if (new Date(formData.endDate) < new Date(formData.startDate)) {
      toast.error('End date cannot be earlier than start date.');
      return;
    }

    setIsSubmitting(true);
    try {
      await leaveApi.createLeave(formData);
      toast.success('Leave request submitted successfully!');
      setShowForm(false);
      setFormData({ startDate: '', endDate: '', type: 'VACATION', reason: '' });
      qc.invalidateQueries({ queryKey: ['leave', 'my'] });
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to submit leave request');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PageShell title="My Leave & PTO">
      <div className="leave-page-wrapper">
        
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">My Leave & PTO</h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Track your paid time off allowance, review request history, and submit new leave requests.
            </p>
          </div>
          <Button
            onClick={() => setShowForm(!showForm)}
            className="flex items-center gap-2"
          >
            {showForm ? <X size={16} /> : <Plus size={16} />}
            {showForm ? 'Cancel Request' : 'New Leave Request'}
          </Button>
        </div>

        {/* PTO Summary Metrics */}
        <div className="leave-stat-grid">
          <LeaveStatCard
            label="Annual Allowance"
            value={`${TOTAL_ALLOWANCE_DAYS} Days`}
            icon={Sun}
            meta="Standard annual PTO quota"
            accentColor="var(--accent)"
          />
          <LeaveStatCard
            label="Days Used"
            value={`${usedDays} Days`}
            icon={CheckCircle2}
            meta="Approved time off this year"
            accentColor="var(--success)"
          />
          <LeaveStatCard
            label="Days Remaining"
            value={`${remainingDays} Days`}
            icon={CalendarDays}
            meta="Available balance for booking"
          />
          <LeaveStatCard
            label="Pending Requests"
            value={pendingCount}
            icon={Clock}
            meta="Awaiting management review"
            accentColor={pendingCount > 0 ? 'var(--warning)' : undefined}
          />
        </div>

        {/* Request Submission Drawer / Card Form */}
        {showForm && (
          <div className="bg-[var(--bg-surface)] border border-[var(--border)] rounded-[var(--radius-md)] p-6 shadow-sm animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-[var(--border)]">
              <div>
                <h2 className="text-lg font-semibold text-[var(--text-primary)]">Submit New Leave Request</h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">Select dates, category, and state reason for time off.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1 rounded-md text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-2)]"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Category Selector */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Leave Category
                </Label>
                <LeaveTypeSelector
                  value={formData.type}
                  onChange={(val: LeaveType) => setFormData({ ...formData, type: val })}
                />
              </div>

              {/* Date Inputs */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <GDatePicker
                  label="Start Date"
                  value={formData.startDate}
                  onChange={(val) => setFormData({ ...formData, startDate: val })}
                  required
                />
                <GDatePicker
                  label="End Date"
                  value={formData.endDate}
                  onChange={(val) => setFormData({ ...formData, endDate: val })}
                  required
                />
              </div>

              {/* Calculated Duration Indicator */}
              {formCalculatedDays > 0 && (
                <div className="flex items-center gap-2 p-3 bg-[var(--accent-muted)] border border-[var(--accent-glow)] rounded-md text-xs text-[var(--accent)] font-medium">
                  <Calendar size={14} />
                  <span>
                    Estimated duration: <strong className="font-mono text-sm">{formCalculatedDays}</strong> working day{formCalculatedDays > 1 ? 's' : ''}.
                  </span>
                </div>
              )}

              {/* Reason / Notes */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Reason & Additional Context
                </Label>
                <Textarea
                  rows={3}
                  value={formData.reason}
                  onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                  placeholder="State the purpose of your leave request..."
                  className="bg-[var(--bg-base)] border-[var(--border)] focus:border-[var(--accent)]"
                  required
                />
              </div>

              {/* Form Actions */}
              <div className="flex justify-end gap-3 pt-2 border-t border-[var(--border)]">
                <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? 'Submitting...' : 'Submit Request'}
                </Button>
              </div>
            </form>
          </div>
        )}

        {/* Filter Controls & List Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pt-2 border-b border-[var(--border)] pb-4">
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[var(--bg-surface-2)] border border-[var(--border)]">
            {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((st) => (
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

        {/* Leaves List */}
        {isLoading ? (
          <TableSkeleton />
        ) : filteredLeaves.length === 0 ? (
          <div className="p-12 text-center flex flex-col items-center bg-[var(--bg-surface)] rounded-lg border border-[var(--border)]">
            <Calendar className="w-10 h-10 text-[var(--text-tertiary)] mb-3" />
            <h3 className="text-base font-semibold text-[var(--text-primary)]">No leave requests found</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-sm">
              {statusFilter !== 'ALL'
                ? `No leave requests matching status "${statusFilter.toLowerCase()}".`
                : "You haven't submitted any leave requests yet."}
            </p>
            {statusFilter === 'ALL' && !showForm && (
              <Button onClick={() => setShowForm(true)} variant="outline" className="mt-4 text-xs gap-1.5">
                <Plus size={14} /> Submit Request Now
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredLeaves.map((leave) => (
              <div key={leave.id} className="leave-request-card">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 pb-3 border-b border-[var(--border)]">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <LeaveTypeBadge type={leave.type} />
                    <LeaveStatusBadge status={leave.status} />
                    <LeaveDurationBadge startDate={leave.startDate} endDate={leave.endDate} />
                  </div>
                  <div className="text-xs font-mono text-[var(--text-tertiary)]">
                    Submitted: {new Date(leave.createdAt).toLocaleDateString()}
                  </div>
                </div>

                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div className="space-y-1.5 flex-1">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                      <Calendar size={14} className="text-[var(--text-secondary)]" />
                      <span className="font-mono">
                        {new Date(leave.startDate).toLocaleDateString()}
                      </span>
                      <span className="text-[var(--text-tertiary)]">→</span>
                      <span className="font-mono">
                        {new Date(leave.endDate).toLocaleDateString()}
                      </span>
                    </div>

                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                      {leave.reason}
                    </p>
                  </div>

                  {leave.reviewNote && (
                    <div className="w-full md:w-80 p-3 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-md text-xs">
                      <span className="font-semibold text-[var(--text-primary)] block mb-1">
                        Reviewer Note:
                      </span>
                      <p className="text-[var(--text-secondary)]">{leave.reviewNote}</p>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

      </div>
    </PageShell>
  );
}
