import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { Calendar, Clock, Video } from 'lucide-react';
import { GAvatar } from '../../components/ui/GAvatar';
import { MeetingDescription } from '../../components/meetings/MeetingDescription';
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

// ── Grouping ─────────────────────────────────────────────────────────────────
type GroupKey = 'happeningNow' | 'today' | 'tomorrow' | 'thisWeek' | 'later';

const GROUP_LABELS: Record<GroupKey, string> = {
  happeningNow: 'Happening now',
  today:        'Later today',
  tomorrow:     'Tomorrow',
  thisWeek:     'This week',
  later:        'Upcoming',
};

const GROUP_ORDER: GroupKey[] = ['happeningNow', 'today', 'tomorrow', 'thisWeek', 'later'];

function startOfDay(d: Date) {
  const c = new Date(d);
  c.setHours(0, 0, 0, 0);
  return c;
}

/**
 * Buckets a meeting by how soon it is. A meeting counts as "happening now" from
 * its start time until an hour after — the server already drops anything older
 * than two hours, so this keeps just-started meetings at the top where the
 * join button is easiest to reach.
 */
function groupFor(scheduledAt: string, now: Date): GroupKey {
  const when = new Date(scheduledAt);
  const minutesAway = (when.getTime() - now.getTime()) / 60000;

  if (minutesAway <= 0 && minutesAway > -60) return 'happeningNow';

  const today    = startOfDay(now);
  const meetDay  = startOfDay(when);
  const dayDelta = Math.round((meetDay.getTime() - today.getTime()) / 86400000);

  if (dayDelta <= 0) return 'today';
  if (dayDelta === 1) return 'tomorrow';
  if (dayDelta <= 7)  return 'thisWeek';
  return 'later';
}

// ── Card ─────────────────────────────────────────────────────────────────────
function MeetingCard({ meeting, live }: { meeting: Meeting; live: boolean }) {
  const dateObj = new Date(meeting.scheduledAt);
  const dateStr = dateObj.toLocaleDateString(undefined, { weekday: 'short', month: 'long', day: 'numeric' });
  const timeStr = dateObj.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

  return (
    <div className={`card meeting-card${live ? ' meeting-card--live' : ''}`}>
      <div className="card-header border-b border-border pb-4 mb-4">
        <h3 className="text-lg font-semibold text-text-primary leading-tight">
          {meeting.title}
        </h3>
        {live && <span className="meeting-card__live-pill">Live</span>}
      </div>

      <div className="card-body flex-1 flex flex-col gap-3">
        {meeting.description && <MeetingDescription text={meeting.description} />}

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
}

// ── Page ─────────────────────────────────────────────────────────────────────
export default function MyMeetings() {
  const { data: meetings, isLoading, isError } = useQuery<Meeting[]>({
    queryKey: ['my-meetings'],
    queryFn: () => apiClient.get('/api/meetings').then(res => res.data),
    // Keeps the "Happening now" bucket honest without a manual refresh.
    refetchInterval: 60_000,
  });

  const grouped = useMemo(() => {
    if (!meetings) return [];
    const now = new Date();
    const buckets = new Map<GroupKey, Meeting[]>();

    for (const m of meetings) {
      const key = groupFor(m.scheduledAt, now);
      const list = buckets.get(key) ?? [];
      list.push(m);
      buckets.set(key, list);
    }

    for (const list of buckets.values()) {
      list.sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
    }

    return GROUP_ORDER
      .filter((k) => (buckets.get(k)?.length ?? 0) > 0)
      .map((k) => ({ key: k, label: GROUP_LABELS[k], items: buckets.get(k)! }));
  }, [meetings]);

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

            {!isLoading && !isError && grouped.length > 0 && (
              <div className="meeting-sections">
                {grouped.map((group) => (
                  <section key={group.key} className="meeting-section">
                    <h2 className="meeting-section__title">
                      {group.label}
                      <span className="meeting-section__count">{group.items.length}</span>
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {group.items.map((meeting) => (
                        <MeetingCard
                          key={meeting.id}
                          meeting={meeting}
                          live={group.key === 'happeningNow'}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
