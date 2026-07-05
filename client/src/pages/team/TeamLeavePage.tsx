import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Textarea } from '../../components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { leaveApi, type CreateLeavePayload, type LeaveType } from '../../api/leave';
import { Calendar, Plus } from 'lucide-react';

const STATUS_COLOR = {
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400',
  REJECTED: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/10 dark:text-red-400',
};

export default function TeamLeavePage() {
  const qc = useQueryClient();
  const toast = useToast();
  
  const [showForm, setShowForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.startDate || !formData.endDate || !formData.reason.trim()) {
      toast.error('Please fill in all required fields.');
      return;
    }
    
    setIsSubmitting(true);
    try {
      await leaveApi.createLeave(formData);
      toast.success('Leave request submitted!');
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
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="My Leave & PTO" />
        <main className="page-area">
          <div className="max-w-5xl mx-auto w-full space-y-6">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">Leave Requests</h1>
                <p className="text-muted-foreground mt-1 text-sm">Manage your time off.</p>
              </div>
              <Button onClick={() => setShowForm(!showForm)}>
                <Plus className="w-4 h-4 mr-2" />
                {showForm ? 'Cancel Request' : 'New Request'}
              </Button>
            </div>

            {showForm && (
              <Card className="border-border shadow-sm mb-8">
                <CardHeader>
                  <CardTitle>Submit Leave Request</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Start Date</Label>
                        <Input 
                          type="date" 
                          value={formData.startDate} 
                          onChange={(e) => setFormData({...formData, startDate: e.target.value})}
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>End Date</Label>
                        <Input 
                          type="date" 
                          value={formData.endDate} 
                          onChange={(e) => setFormData({...formData, endDate: e.target.value})}
                          required
                        />
                      </div>
                    </div>
                    
                    <div className="space-y-2">
                      <Label>Leave Type</Label>
                      <Select 
                        value={formData.type} 
                        onValueChange={(val: any) => {
                          if (val) setFormData({...formData, type: val as LeaveType});
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="VACATION">Vacation</SelectItem>
                          <SelectItem value="SICK">Sick Leave</SelectItem>
                          <SelectItem value="PERSONAL">Personal Time</SelectItem>
                          <SelectItem value="OTHER">Other</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label>Reason / Notes</Label>
                      <Textarea 
                        rows={3} 
                        value={formData.reason}
                        onChange={(e) => setFormData({...formData, reason: e.target.value})}
                        placeholder="Briefly explain your request"
                        required
                      />
                    </div>

                    <div className="flex justify-end gap-3 pt-2">
                      <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
                      <Button type="submit" disabled={isSubmitting}>
                        {isSubmitting ? 'Submitting...' : 'Submit Request'}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            )}

            {isLoading ? (
              <TableSkeleton />
            ) : leaves?.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center bg-card text-card-foreground rounded-lg border border-border">
                <Calendar className="w-12 h-12 text-slate-400 mb-4" />
                <h3 className="text-lg font-medium">No leave requests</h3>
                <p className="text-muted-foreground">You haven't submitted any leave requests yet.</p>
              </div>
            ) : (
              <div className="grid gap-4">
                {leaves?.map((leave) => (
                  <Card key={leave.id} className="border-border shadow-sm">
                    <CardContent className="p-4 md:p-6 flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
                      <div className="flex-1 space-y-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="font-semibold text-lg">{leave.type.replace('_', ' ')} Leave</h3>
                          <Badge variant="outline" className={`${STATUS_COLOR[leave.status]} uppercase`}>
                            {leave.status}
                          </Badge>
                        </div>
                        <p className="text-sm font-medium">
                          {new Date(leave.startDate).toLocaleDateString()} — {new Date(leave.endDate).toLocaleDateString()}
                        </p>
                        <p className="text-sm text-muted-foreground mt-2">{leave.reason}</p>
                        {leave.reviewNote && (
                          <div className="mt-3 p-3 bg-slate-50 dark:bg-slate-800/50 rounded-md border border-slate-200 dark:border-slate-700 text-sm">
                            <span className="font-semibold">Reviewer Note:</span> {leave.reviewNote}
                          </div>
                        )}
                      </div>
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
