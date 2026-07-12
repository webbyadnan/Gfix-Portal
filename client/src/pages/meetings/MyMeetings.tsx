import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { Calendar, Clock, Video, User } from 'lucide-react';
import { GAvatar } from '../../components/ui/GAvatar';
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

                      <div className="card-footer mt-6 pt-4 border-t border-border">
                        <a 
                          href={meeting.meetUrl} 
                          target="_blank" 
                          rel="noreferrer"
                          className="btn btn-primary w-full flex items-center justify-center gap-2"
                        >
                          <Video size={18} />
                          Join Google Meet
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
    </div>
  );
}
