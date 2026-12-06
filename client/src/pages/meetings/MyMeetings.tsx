import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { Calendar, Clock, Video, Info, Sparkles, CheckCircle2, ArrowRight, Loader2 } from 'lucide-react';
import { GAvatar } from '../../components/ui/GAvatar';
import { GModal } from '../../components/ui/GModal';
import { MeetingDescription } from '../../components/meetings/MeetingDescription';
import { useClearEntityNotifications } from '../../hooks/useClearEntityNotifications';
import { aiDecomposeApi, type MeetingActionItem } from '../../api/aiDecompose';
import { useToast } from '../../components/ui/Toast';
import PageShell from '../../components/layout/PageShell';
import { formatTimeOfDay } from '../../lib/timeFormat';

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
  summary?: string | null;
  actionItems?: MeetingActionItem[] | null;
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
  const timeStr = formatTimeOfDay(dateObj, { hour: '2-digit', minute: '2-digit' });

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
  const [generatingAi, setGeneratingAi] = useState(false);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const toast = useToast();

  useClearEntityNotifications(selectedMeeting?.id);

  const { data: meetings, isLoading, isError } = useQuery<Meeting[]>({
    queryKey: ['my-meetings'],
    queryFn: () => apiClient.get('/api/meetings').then(res => res.data),
    // Keeps the "Happening now" bucket honest without a manual refresh.
    refetchInterval: 60_000,
  });

  const handleGenerateAiSummary = async (meetingId: string) => {
    setGeneratingAi(true);
    try {
      const res = await aiDecomposeApi.generateMeetingActionItems(meetingId);
      queryClient.invalidateQueries({ queryKey: ['my-meetings'] });
      setSelectedMeeting((prev) => (prev && prev.id === meetingId ? { ...prev, summary: res.data.summary, actionItems: res.data.actionItems } : prev));
      toast.success('AI summary & action items generated');
    } catch {
      toast.error('Failed to generate AI summary');
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleConvertActionItem = async (meetingId: string, actionItemId: string) => {
    setConvertingId(actionItemId);
    try {
      await aiDecomposeApi.convertActionItemToTask(meetingId, { actionItemId });
      queryClient.invalidateQueries({ queryKey: ['my-meetings'] });
      setSelectedMeeting((prev) => {
        if (!prev) return prev;
        const updated = (prev.actionItems || []).map((it) => (it.id === actionItemId ? { ...it, status: 'CONVERTED' as const } : it));
        return { ...prev, actionItems: updated };
      });
      toast.success('Action item converted into a Task!');
    } catch {
      toast.error('Failed to convert action item to task');
    } finally {
      setConvertingId(null);
    }
  };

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
                    {formatTimeOfDay(selectedMeeting.scheduledAt, {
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

            {/* AI Summary & Action Items Section */}
            <div style={{ background: 'rgba(99, 102, 241, 0.05)', border: '1px solid rgba(99, 102, 241, 0.2)', borderRadius: 10, padding: 14, marginTop: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: '#6366f1', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Sparkles size={15} /> AI Meeting Intelligence
                </span>
                <button
                  onClick={() => handleGenerateAiSummary(selectedMeeting.id)}
                  disabled={generatingAi}
                  style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#6366f1', color: '#fff', border: 'none', borderRadius: 6, padding: '5px 12px', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}
                >
                  {generatingAi ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                  {generatingAi ? 'Analyzing…' : selectedMeeting.summary ? 'Re-generate' : 'Generate Action Items'}
                </button>
              </div>

              {selectedMeeting.summary ? (
                <div>
                  <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 12, lineHeight: 1.5, background: 'var(--bg-surface)', padding: 8, borderRadius: 6 }}>
                    {selectedMeeting.summary}
                  </p>

                  <h5 style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>Action Items</h5>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {selectedMeeting.actionItems && selectedMeeting.actionItems.length > 0 ? (
                      selectedMeeting.actionItems.map((item) => (
                        <div key={item.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 10px', background: 'var(--bg-surface)', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12 }}>
                          <div>
                            <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{item.title}</span>
                            {item.assigneeName && <span style={{ color: 'var(--text-muted)', marginLeft: 6 }}>• Assign: {item.assigneeName}</span>}
                          </div>
                          {item.status === 'CONVERTED' ? (
                            <span style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 11, color: '#22c55e', fontWeight: 600 }}>
                              <CheckCircle2 size={12} /> Converted
                            </span>
                          ) : (
                            <button
                              onClick={() => handleConvertActionItem(selectedMeeting.id, item.id)}
                              disabled={convertingId === item.id}
                              style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '3px 8px', background: 'rgba(99, 102, 241, 0.12)', color: '#6366f1', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: 11, fontWeight: 600 }}
                            >
                              {convertingId === item.id ? <Loader2 size={11} className="animate-spin" /> : <ArrowRight size={11} />}
                              Convert to Task
                            </button>
                          )}
                        </div>
                      ))
                    ) : (
                      <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>No action items found in meeting notes.</p>
                    )}
                  </div>
                </div>
              ) : (
                <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Click the button above to have AI summarize key takeaways and extract actionable tasks for attendees.</p>
              )}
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
