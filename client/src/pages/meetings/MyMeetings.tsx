import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { Calendar, Clock, Video, User, Info } from 'lucide-react';
import { GAvatar } from '../../components/ui/GAvatar';
import { GModal } from '../../components/ui/GModal';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';

interface UserInfo {
  id: string;
  name: string;
  avatarUrl?: string | null;
}

interface Meeting {
  id: string;
  title: string;
  description?: string;
  meetUrl: string;
  scheduledAt: string;
  createdBy: UserInfo;
}

export default function MyMeetings() {
  const [selectedMeeting, setSelectedMeeting] = useState<Meeting | null>(null);
  const { data: meetings, isLoading, isError } = useQuery<Meeting[]>({
    queryKey: ['my-meetings'],
    queryFn: () => apiClient.get('/api/meetings').then(res => res.data)
  });

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="My Meetings" />
        <main className="page-area">
          <div className="page-container">
            <header className="page-header">
              <div>
                <h1 className="page-title">My Meetings</h1>
                <p className="page-subtitle">View and join your upcoming scheduled meetings.</p>
              </div>
            </header>

            {isLoading && (
              <div className="p-8 text-center text-sm text-text-muted">Loading meetings...</div>
            )}

            {isError && (
              <div className="p-8 text-center text-sm text-red-500">
                Failed to load meetings. Please try again.
              </div>
            )}

            {!isLoading && !isError && meetings && meetings.length === 0 && (
              <div className="empty-state">
                <Calendar className="empty-icon" size={48} />
                <h3 className="empty-title">No upcoming meetings</h3>
                <p className="empty-subtitle">You have no scheduled meetings at this time.</p>
              </div>
            )}

            {!isLoading && !isError && meetings && meetings.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {meetings.map(meeting => {
                  const dateObj = new Date(meeting.scheduledAt);
                  const dateStr = dateObj.toLocaleDateString(undefined, {
                    weekday: 'short', month: 'long', day: 'numeric'
                  });
                  const timeStr = dateObj.toLocaleTimeString(undefined, {
                    hour: '2-digit', minute: '2-digit'
                  });

                  return (
                    <div key={meeting.id} className="card hover:shadow-md transition-shadow flex flex-col h-full">
                      <div className="card-header border-b border-border pb-4 mb-4">
                        <h3 className="text-lg font-semibold text-text-primary leading-tight">
                          {meeting.title}
                        </h3>
                      </div>
                      
                      <div className="card-body flex-1 flex flex-col gap-3">
                        {meeting.description && (
                          <p className="text-sm text-text-secondary whitespace-pre-wrap mb-2 line-clamp-3">
                            {meeting.description}
                          </p>
                        )}
                        
                        <div className="flex items-center gap-2 text-sm text-text-secondary mt-auto">
                          <Calendar size={16} className="text-accent" />
                          <span>{dateStr}</span>
                        </div>
                        
                        <div className="flex items-center gap-2 text-sm text-text-secondary">
                          <Clock size={16} className="text-accent" />
                          <span>{timeStr}</span>
                        </div>

                        <div className="flex items-center gap-2 text-sm text-text-secondary mt-2">
                          <GAvatar src={meeting.createdBy.avatarUrl} name={meeting.createdBy.name} size="sm" />
                          <span>Scheduled by {meeting.createdBy.name}</span>
                        </div>
                      </div>

                      <div className="card-footer mt-6 pt-4 border-t border-border flex gap-3">
                        <button
                          onClick={() => setSelectedMeeting(meeting)}
                          className="btn btn-secondary flex-1 flex items-center justify-center gap-2 py-2"
                        >
                          <Info size={16} />
                          Details
                        </button>
                        <a 
                          href={meeting.meetUrl} 
                          target="_blank" 
                          rel="noreferrer"
                          className="btn btn-primary flex-1 flex items-center justify-center gap-2 py-2"
                        >
                          <Video size={16} />
                          Join
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </main>
      </div>

      <GModal
        open={!!selectedMeeting}
        onClose={() => setSelectedMeeting(null)}
        title="Meeting Details"
      >
        {selectedMeeting && (
          <div className="flex flex-col gap-4 text-sm">
            <div>
              <h4 className="font-semibold text-text-primary mb-1">Title</h4>
              <p className="text-text-secondary">{selectedMeeting.title}</p>
            </div>
            
            {selectedMeeting.description && (
              <div>
                <h4 className="font-semibold text-text-primary mb-1">Description</h4>
                <p className="text-text-secondary whitespace-pre-wrap">{selectedMeeting.description}</p>
              </div>
            )}
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <h4 className="font-semibold text-text-primary mb-1">Date</h4>
                <div className="flex items-center gap-2 text-text-secondary">
                  <Calendar size={16} className="text-accent" />
                  <span>
                    {new Date(selectedMeeting.scheduledAt).toLocaleDateString(undefined, {
                      weekday: 'short', month: 'long', day: 'numeric'
                    })}
                  </span>
                </div>
              </div>
              
              <div>
                <h4 className="font-semibold text-text-primary mb-1">Time</h4>
                <div className="flex items-center gap-2 text-text-secondary">
                  <Clock size={16} className="text-accent" />
                  <span>
                    {new Date(selectedMeeting.scheduledAt).toLocaleTimeString(undefined, {
                      hour: '2-digit', minute: '2-digit'
                    })}
                  </span>
                </div>
              </div>
            </div>

            <div>
              <h4 className="font-semibold text-text-primary mb-1">Scheduled By</h4>
              <div className="flex items-center gap-2 text-text-secondary">
                <GAvatar src={selectedMeeting.createdBy.avatarUrl} name={selectedMeeting.createdBy.name} size="sm" />
                <span>{selectedMeeting.createdBy.name}</span>
              </div>
            </div>
            
            <div className="mt-4 pt-4 border-t border-border flex justify-end">
              <a 
                href={selectedMeeting.meetUrl} 
                target="_blank" 
                rel="noreferrer"
                className="btn btn-primary flex items-center justify-center gap-2"
              >
                <Video size={18} />
                Join Google Meet
              </a>
            </div>
          </div>
        )}
      </GModal>
    </div>
  );
}
