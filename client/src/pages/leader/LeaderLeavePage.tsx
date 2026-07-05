import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { Card, CardContent } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { leaveApi, type LeaveStatus } from '../../api/leave';
import { Calendar, User, Check, X } from 'lucide-react';
import { Textarea } from '../../components/ui/textarea';

const STATUS_COLOR = {
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400',
  REJECTED: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-400',
};

export default function LeaderLeavePage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [reviewNote, setReviewNote] = useState<Record<string, string>>({});
  const [isUpdating, setIsUpdating] = useState<string | null>(null);

  const { data: leaves, isLoading } = useQuery({
    queryKey: ['leave', 'department'],
    queryFn: leaveApi.getDepartmentLeaves,
  });

  const handleUpdateStatus = async (id: string, status: LeaveStatus) => {
    setIsUpdating(id);
    try {
      await leaveApi.updateStatus(id, { status, reviewNote: reviewNote[id] });
      toast.success(`Leave request ${status.toLowerCase()}`);
      qc.invalidateQueries({ queryKey: ['leave', 'department'] });
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update request');
    } finally {
      setIsUpdating(null);
    }
  };

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Department Leave Requests" />
        <main className="page-area">
          <div className="max-w-5xl mx-auto w-full space-y-6">
            <div className="mb-6">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">Leave Approvals</h1>
              <p className="text-muted-foreground mt-1 text-sm">Review leave requests from your team.</p>
            </div>

            {isLoading ? (
              <TableSkeleton />
            ) : leaves?.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center bg-card text-card-foreground rounded-lg border border-border">
                <Calendar className="w-12 h-12 text-slate-400 mb-4" />
                <h3 className="text-lg font-medium">No leave requests</h3>
                <p className="text-muted-foreground">Your team hasn't submitted any leave requests yet.</p>
              </div>
            ) : (
              <div className="grid gap-4">
                {leaves?.map((leave) => (
                  <Card key={leave.id} className="border-border shadow-sm">
                    <CardContent className="p-4 md:p-6 flex flex-col lg:flex-row gap-6 justify-between">
                      <div className="flex-1 space-y-3">
                        <div className="flex items-center gap-3">
                          <div className="flex items-center gap-2">
                            {leave.user?.avatarUrl ? (
                              <img src={leave.user.avatarUrl} alt={leave.user.name} className="w-8 h-8 rounded-full object-cover" />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center">
                                <User className="w-4 h-4 text-slate-500" />
                              </div>
                            )}
                            <span className="font-bold text-lg">{leave.user?.name}</span>
                          </div>
                          <Badge variant="outline" className={`${STATUS_COLOR[leave.status]} uppercase`}>
                            {leave.status}
                          </Badge>
                        </div>
                        
                        <div>
                          <h3 className="font-semibold">{leave.type.replace('_', ' ')}</h3>
                          <p className="text-sm font-medium mt-1">
                            {new Date(leave.startDate).toLocaleDateString()} — {new Date(leave.endDate).toLocaleDateString()}
                          </p>
                        </div>

                        <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-md text-sm border border-border">
                          <span className="font-semibold text-slate-600 dark:text-slate-400">Reason:</span> {leave.reason}
                        </div>
                      </div>

                      {leave.status === 'PENDING' ? (
                        <div className="lg:w-72 space-y-3">
                          <Textarea 
                            placeholder="Add a review note (optional)"
                            value={reviewNote[leave.id] || ''}
                            onChange={(e) => setReviewNote({ ...reviewNote, [leave.id]: e.target.value })}
                            rows={2}
                          />
                          <div className="flex gap-2">
                            <Button 
                              variant="outline" 
                              className="flex-1 border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:hover:bg-red-900/20"
                              onClick={() => handleUpdateStatus(leave.id, 'REJECTED')}
                              disabled={isUpdating === leave.id}
                            >
                              <X className="w-4 h-4 mr-1" /> Reject
                            </Button>
                            <Button 
                              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                              onClick={() => handleUpdateStatus(leave.id, 'APPROVED')}
                              disabled={isUpdating === leave.id}
                            >
                              <Check className="w-4 h-4 mr-1" /> Approve
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="lg:w-72">
                           {leave.reviewNote && (
                              <div className="text-sm p-3 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-md">
                                <span className="font-semibold">Your Note:</span> {leave.reviewNote}
                              </div>
                           )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
