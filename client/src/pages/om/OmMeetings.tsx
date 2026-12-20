import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { Calendar, Clock, Video, Plus, Trash2, X, Loader2, Link as LinkIcon, Users } from 'lucide-react';
import { useToast } from '../../components/ui/Toast';
import { GAvatar } from '../../components/ui/GAvatar';
import { MeetingDescription } from '../../components/meetings/MeetingDescription';
import { GDatePicker } from '../../components/ui/GDatePicker';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import PageShell from '../../components/layout/PageShell';
import { formatTimeOfDay } from '../../lib/timeFormat';
import '../tasks.css';

interface UserInfo {
  id: string;
  name: string;
  avatarUrl?: string | null;
  role: string;
}

interface Meeting {
  id: string;
  title: string;
  description?: string;
  /** Absent for in-person meetings. */
  meetUrl?: string | null;
  scheduledAt: string;
  invitees: { user: UserInfo }[];
}

export default function OmMeetings() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [meetingToDelete, setMeetingToDelete] = useState<Meeting | null>(null);

  // Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [meetUrl, setMeetUrl] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [recipientType, setRecipientType] = useState<'ALL' | 'USER'>('ALL');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);

  // Fetch Meetings
  const { data: meetings, isLoading } = useQuery<Meeting[]>({
    queryKey: ['om-meetings'],
    queryFn: () => apiClient.get('/api/meetings').then(res => res.data)
  });

  // Fetch Users for Invites
  const { data: users = [] } = useQuery<UserInfo[]>({
    queryKey: ['om-users'],
    queryFn: () => apiClient.get('/api/om/users').then(res => res.data),
    enabled: showForm
  });

  // Create Mutation
  const createMutation = useMutation({
    mutationFn: (data: any) => apiClient.post('/api/meetings', data),
    onSuccess: () => {
      toast.success('Meeting scheduled and invitations sent successfully!');
      queryClient.invalidateQueries({ queryKey: ['om-meetings'] });
      setShowForm(false);
      resetForm();
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Failed to schedule meeting.');
    }
  });

  // Delete Mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/api/meetings/${id}`),
    onSuccess: () => {
      toast.success('Meeting cancelled.');
      queryClient.invalidateQueries({ queryKey: ['om-meetings'] });
    },
    onError: () => {
      toast.error('Failed to cancel meeting.');
    }
  });

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setMeetUrl('');
    setDate('');
    setTime('');
    setRecipientType('ALL');
    setSelectedUserIds([]);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    // meetUrl is optional — in-person meetings have no link, and sometimes the
    // link is shared after scheduling.
    if (!title || !date || !time) {
      toast.error('Please fill in all required fields.');
      return;
    }
    if (recipientType === 'USER' && selectedUserIds.length === 0) {
      toast.error('Please select at least one user.');
      return;
    }

    // Combine date (YYYY-MM-DD) and time (HH:MM)
    const scheduledAt = new Date(`${date}T${time}`).toISOString();

    createMutation.mutate({
      title,
      description,
      // Send undefined rather than '' so the optional url() validation passes.
      meetUrl: meetUrl.trim() || undefined,
      scheduledAt,
      recipientType,
      userIds: recipientType === 'USER' ? selectedUserIds : undefined
    });
  };

  const toggleUserSelection = (userId: string) => {
    setSelectedUserIds(prev =>
      prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
    );
  };

  return (
    <PageShell title="OM Meetings">
      <div className="page-container">
        <header className="page-header flex justify-between items-center flex-wrap gap-4 mb-6">
          <div>
            <h1 className="page-title">Meeting Scheduler</h1>
            <p className="page-subtitle">Schedule Google Meet calls and notify team members.</p>
          </div>
          <button 
            onClick={() => setShowForm(!showForm)} 
            className="tasks-btn tasks-btn--primary flex items-center gap-2"
          >
            {showForm ? <X size={16} /> : <Plus size={16} />}
            {showForm ? 'Cancel' : 'Schedule Meeting'}
          </button>
        </header>

        {/* Schedule Form */}
        {showForm && (
          <form onSubmit={handleCreate} className="mb-10">
            <div className="task-create-form shadow-md">
              <div>
                <h2 className="text-lg font-semibold text-text-primary border-b border-border pb-4 mb-4">Create New Meeting</h2>
              </div>

              <div className="task-create-form__row">
                <div>
                  <label className="task-create-form__label">Meeting Topic *</label>
                  <div className="fw"><input 
                    type="text" 
                    value={title} 
                    onChange={e => setTitle(e.target.value)} 
                    placeholder="e.g. Weekly Sync"
                    required
                  /></div>
                </div>
                <div className="flex flex-col">
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="task-create-form__label m-0 flex items-center gap-1.5">
                      <LinkIcon size={14} /> Google Meet URL
                      <span className="font-normal text-[var(--text-tertiary)]">(optional)</span>
                    </label>
                    <a
                      href="https://meet.google.com/new"
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-accent hover:underline flex items-center gap-1 font-semibold"
                    >
                      <Video size={12} /> Create Meet Link
                    </a>
                  </div>
                  <div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}><input
                    type="url"
                    value={meetUrl}
                    onChange={e => setMeetUrl(e.target.value)}
                    placeholder="Leave empty for an in-person meeting"
                  /></div>
                </div>
              </div>

              <div className="task-create-form__row">
                <div>
                  <GDatePicker
                    label="Date *"
                    value={date}
                    onChange={setDate}
                    required={true}
                  />
                </div>
                <div>
                  <label className="task-create-form__label">Time *</label>
                  <div className="fw" style={{ '--dl': '-4s' } as React.CSSProperties}><input 
                    type="time" 
                    value={time} 
                    onChange={e => setTime(e.target.value)} 
                    required
                  /></div>
                </div>
              </div>

              <div>
                <label className="task-create-form__label">Agenda / Description</label>
                <div className="fw">
                  <textarea 
                    value={description} 
                    onChange={e => setDescription(e.target.value)} 
                    placeholder="What is this meeting about?"
                  />
                </div>
              </div>

              <div>
                <label className="task-create-form__label mb-3 block">Who should be invited?</label>
                <div className="flex gap-4 mb-3">
                  <label className="flex items-center gap-2 cursor-pointer text-sm font-medium text-text-primary">
                    <input 
                      type="radio" 
                      name="recipientType" 
                      checked={recipientType === 'ALL'} 
                      onChange={() => setRecipientType('ALL')} 
                      className="accent-accent"
                      style={{ width: 'auto', appearance: 'auto', padding: 0 }}
                    />
                    All Active Employees
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-sm font-medium text-text-primary">
                    <input 
                      type="radio" 
                      name="recipientType" 
                      checked={recipientType === 'USER'} 
                      onChange={() => setRecipientType('USER')} 
                      className="accent-accent"
                      style={{ width: 'auto', appearance: 'auto', padding: 0 }}
                    />
                    Specific Members
                  </label>
                </div>

                {recipientType === 'USER' && (
                  <div className="border border-border rounded-lg max-h-60 overflow-y-auto p-2 bg-bg-surface-hover/30 mt-2">
                    {users.length === 0 ? (
                      <div className="p-4 text-center text-sm text-text-muted">Loading users...</div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                        {users.map(u => (
                          <label key={u.id} className="flex items-center gap-3 p-2 hover:bg-bg-surface rounded-md cursor-pointer border border-transparent hover:border-border transition-colors m-0">
                            <input 
                              type="checkbox" 
                              checked={selectedUserIds.includes(u.id)}
                              onChange={() => toggleUserSelection(u.id)}
                              className="accent-accent m-0"
                              style={{ width: 'auto', appearance: 'auto', padding: 0 }}
                            />
                            <GAvatar src={u.avatarUrl} name={u.name} size="sm" />
                            <div className="flex flex-col">
                              <span className="text-sm font-medium text-text-primary leading-tight">{u.name}</span>
                              <span className="text-xs text-text-muted">{u.role}</span>
                            </div>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="task-create-form__footer">
                <button 
                  type="submit" 
                  className="tasks-btn tasks-btn--primary"
                  disabled={createMutation.isPending}
                >
                  {createMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Calendar size={16} />}
                  {createMutation.isPending ? 'Scheduling...' : 'Schedule & Send Invites'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Meetings List */}
        <div>
          <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
            <Clock className="text-accent" />
            Your Scheduled Meetings
          </h2>

          {isLoading ? (
            <div className="text-center py-12 text-text-muted">Loading meetings...</div>
          ) : !meetings || meetings.length === 0 ? (
            <div className="empty-state">
              <Calendar className="empty-icon" size={48} />
              <h3 className="empty-title">No Meetings Scheduled</h3>
              <p className="empty-subtitle">You have not scheduled any upcoming meetings.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
              {meetings.map(meeting => {
                const dateObj = new Date(meeting.scheduledAt);
                const dateStr = dateObj.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
                const timeStr = formatTimeOfDay(dateObj, { hour: '2-digit', minute: '2-digit' });

                return (
                  <div key={meeting.id} className="card flex flex-col h-full border-l-4 border-l-accent hover:shadow-md transition-shadow">
                    <div className="card-header pb-3 mb-3 border-b border-border flex justify-between items-start">
                      <h3 className="text-lg font-semibold text-text-primary leading-tight pr-4">
                        {meeting.title}
                      </h3>
                      <button 
                        onClick={() => setMeetingToDelete(meeting)}
                        className="text-text-muted hover:text-red-500 transition-colors shrink-0"
                        title="Cancel Meeting"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>

                    <div className="card-body flex-1 flex flex-col gap-3">
                      {meeting.description && <MeetingDescription text={meeting.description} />}

                      <div className="flex items-center gap-2 text-sm text-text-primary font-medium mt-auto">
                        <Calendar size={16} className="text-accent" />
                        <span>{dateStr}</span>
                        <span className="mx-1">•</span>
                        <Clock size={16} className="text-accent" />
                        <span>{timeStr}</span>
                      </div>

                      <div className="flex items-center gap-2 text-sm text-text-secondary">
                        <Users size={16} />
                        <span>{meeting.invitees?.length || 0} Invitees</span>
                      </div>
                    </div>

                    <div className="card-footer mt-4 pt-4 border-t border-border flex items-center justify-between gap-4">
                      {meeting.meetUrl ? (
                        <a
                          href={meeting.meetUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-secondary flex-1 flex items-center justify-center gap-2 hover:bg-bg-surface-hover"
                        >
                          <Video size={16} />
                          Open Meet Room
                        </a>
                      ) : (
                        /* No link — say so rather than rendering a dead button. */
                        <span className="flex-1 text-center text-xs text-[var(--text-tertiary)] py-2">
                          In person · no link
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!meetingToDelete}
        title="Cancel Meeting"
        message="Are you sure you want to cancel this meeting?"
        confirmLabel={deleteMutation.isPending ? 'Cancelling…' : 'Cancel Meeting'}
        isPending={deleteMutation.isPending}
        onConfirm={() => {
          if (meetingToDelete) deleteMutation.mutate(meetingToDelete.id);
          setMeetingToDelete(null);
        }}
        onCancel={() => setMeetingToDelete(null)}
      />
    </PageShell>
  );
}
