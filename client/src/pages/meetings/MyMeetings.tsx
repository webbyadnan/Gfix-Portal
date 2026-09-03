import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { Calendar, Clock, Video, Info } from 'lucide-react';
import { GAvatar } from '../../components/ui/GAvatar';
import { GModal } from '../../components/ui/GModal';
import { MeetingDescription } from '../../components/meetings/MeetingDescription';
import { useClearEntityNotifications } from '../../hooks/useClearEntityNotifications';
import PageShell from '../../components/layout/PageShell';

interface UserInfo {
  id: string;
  name: string;
  avatarUrl?: string | null;
}

interface Meeting {
  id: string;
  title: string;
  description?: string;
  /** Absent for in-person meetings. */
  meetUrl?: string | null;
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
function MeetingCard({ meeting, live, onDetails }: { meeting: Meeting; live: boolean; onDetails: () => void }) {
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

      <div className="card-footer mt-6 pt-4 border-t border-border flex gap-3">
        <button
          type="button"
          onClick={onDetails}
          className="btn btn-secondary flex-1 flex items-center justify-center gap-2 py-2"
        >
          <Info size={16} />
          Details
        </button>
        {meeting.meetUrl ? (
          <a
            href={meeting.meetUrl}
            target="_blank"
            rel="noreferrer"
            className="btn btn-primary flex-1 flex items-center justify-center gap-2 py-2"
          >
            <Video size={16} />
            Join
          </a>
        ) : (
          /* In-person meeting — a disabled-looking Join button would be a lie. */
          <span className="flex-1 text-center text-xs text-[var(--text-tertiary)] py-2 self-center">
            In person · no link
          </span>
        )}
      </div>
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────
export default function MyMeetings() {
  const [selectedMeeting, setSelectedMeeting] = useState<Meeting | null>(null);
  useClearEntityNotifications(selectedMeeting?.id);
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
    <PageShell title="My Meetings">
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
                      onDetails={() => setSelectedMeeting(meeting)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* Details modal — ported from the parallel redesign on origin. */}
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
                      weekday: 'short', month: 'long', day: 'numeric',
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
                      hour: '2-digit', minute: '2-digit',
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
              {selectedMeeting.meetUrl ? (
                <a
                  href={selectedMeeting.meetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-primary flex items-center justify-center gap-2"
                >
                  <Video size={18} />
                  Join Google Meet
                </a>
              ) : (
                <span className="text-sm text-text-secondary">
                  This meeting has no link — it is in person, or the link will be shared separately.
                </span>
              )}
            </div>
          </div>
        )}
      </GModal>
    </PageShell>
  );
}
