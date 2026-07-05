import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { leaderAttendanceApi, type LeaderAttendanceRecord, type AttendanceStatus } from '../../api/leaderAttendance';
import { attendanceApi, type AttendanceRecord } from '../../api/attendance';
import { GStatusBadge } from '../../components/ui/GStatusBadge';
import { GAvatar } from '../../components/ui/GAvatar';
import { GSpinner } from '../../components/ui/GSpinner';
import '../phase6.css';

function toMonthKey(d: Date) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
function formatMonthLabel(d: Date) { return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }); }
function formatDate(iso: string) { return new Date(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }); }
function formatTime(iso: string | null | undefined) { if (!iso) return '—'; return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true }); }

const NOTE_MAX = 55;
function NoteCell({ id, note }: { id: string; note: string | null }) {
  const [open, setOpen] = useState(false);
  if (!note?.trim()) return <span style={{ color: 'var(--text-tertiary)', fontStyle: 'italic' }}>—</span>;
  const long = note.length > NOTE_MAX;
  return (
    <span id={`note-${id}`} onClick={() => long && setOpen(o => !o)} style={{ cursor: long ? 'pointer' : 'default', fontSize: 13, color: 'var(--text-secondary)' }}>
      {!long || open ? note : `${note.slice(0, NOTE_MAX)}…`}
      {long && <span style={{ color: 'var(--accent)', marginLeft: 4 }}>{open ? 'less' : 'more'}</span>}
    </span>
  );
}

export default function LeaderAttendance() {
  const [month, setMonth] = useState(() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1); });
  const [tab, setTab] = useState<'team' | 'mine'>('team');
  const isNow = (() => { const n = new Date(); return month.getFullYear() === n.getFullYear() && month.getMonth() === n.getMonth(); })();
  const monthKey = toMonthKey(month);

  const { data: teamRecords = [], isLoading: teamLoading } = useQuery({
    queryKey: ['leader', 'attendance', monthKey],
    queryFn: () => leaderAttendanceApi.getAttendance(monthKey),
    enabled: tab === 'team',
  });

  const { data: myRecords = [], isLoading: myLoading } = useQuery({
    queryKey: ['attendance', 'history', monthKey],
    queryFn: () => attendanceApi.getMyHistory(monthKey),
    enabled: tab === 'mine',
  });

  const active  = tab === 'team' ? teamRecords : myRecords;
  const loading = tab === 'team' ? teamLoading : myLoading;
  const presentCount = active.filter(r => r.status === 'PRESENT').length;
  const lateCount    = active.filter(r => r.status === 'LATE').length;
  const absentCount  = active.filter(r => r.status === 'ABSENT').length;

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Attendance" />
        <main className="page-area">
          <div className="p6-page p6-page--wide">
            <div className="p6-header">
              <div className="p6-header__left">
                <h1>{tab === 'team' ? 'Department Attendance' : 'My Attendance'}</h1>
                <p>{tab === 'team' ? "Monthly view of your team's check-ins." : 'Your personal attendance log.'}</p>
              </div>
            </div>

            {/* Tab toggle */}
            <div className="scope-toggle" style={{ alignSelf: 'flex-start' }}>
              <button id="tab-team-attendance" className={`scope-toggle__btn${tab === 'team' ? ' scope-toggle__btn--active' : ''}`} onClick={() => setTab('team')}>Team Attendance</button>
              <button id="tab-my-attendance"   className={`scope-toggle__btn${tab === 'mine' ? ' scope-toggle__btn--active' : ''}`} onClick={() => setTab('mine')}>My Attendance</button>
            </div>

            {/* Month nav + chips */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div className="month-nav">
                <button className="month-nav__btn" onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() - 1, 1))}><ChevronLeft size={15} /></button>
                <span className="month-nav__label">{formatMonthLabel(month)}</span>
                <button className="month-nav__btn" disabled={isNow} onClick={() => !isNow && setMonth(m => new Date(m.getFullYear(), m.getMonth() + 1, 1))}><ChevronRight size={15} /></button>
              </div>
              {!loading && active.length > 0 && (
                <div className="stat-chips">
                  <span className="stat-chip stat-chip--success">{presentCount} Present</span>
                  <span className="stat-chip stat-chip--warning">{lateCount} Late</span>
                  <span className="stat-chip stat-chip--danger">{absentCount} Absent</span>
                </div>
              )}
            </div>

            {/* Table */}
            <div className="p6-table-wrap">
              {loading ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><GSpinner size="md" /></div>
              ) : active.length === 0 ? (
                <div className="p6-empty">
                  <div className="p6-empty__icon"><Calendar size={36} /></div>
                  <div className="p6-empty__title">No records</div>
                  <div className="p6-empty__sub">No attendance records for {formatMonthLabel(month)}.</div>
                </div>
              ) : tab === 'team' ? (
                <table className="p6-table">
                  <thead><tr><th>Date</th><th>Member</th><th>Status</th><th>Check-in</th><th>Check-out</th><th>Note</th></tr></thead>
                  <tbody>
                    {(teamRecords as LeaderAttendanceRecord[]).map(rec => (
                      <tr key={rec.id} id={`attendance-row-${rec.id}`}>
                        <td style={{ fontWeight: 500 }}>{formatDate(rec.date)}</td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <GAvatar src={rec.user.avatarUrl} name={rec.user.name} size="xs" />
                            <span style={{ fontWeight: 500 }}>{rec.user.name}</span>
                          </div>
                        </td>
                        <td><GStatusBadge status={rec.status} /></td>
                        <td className="mono">{formatTime(rec.checkIn)}</td>
                        <td className="mono">{formatTime(rec.checkOut)}</td>
                        <td><NoteCell id={rec.id} note={rec.note} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="p6-table">
                  <thead><tr><th>Date</th><th>Status</th><th>Check-in</th><th>Check-out</th><th>Note</th></tr></thead>
                  <tbody>
                    {(myRecords as AttendanceRecord[]).map(rec => (
                      <tr key={rec.id} id={`attendance-row-${rec.id}`}>
                        <td style={{ fontWeight: 500 }}>{formatDate(rec.date)}</td>
                        <td><GStatusBadge status={rec.status} /></td>
                        <td className="mono">{formatTime(rec.checkIn)}</td>
                        <td className="mono">{formatTime(rec.checkOut)}</td>
                        <td><NoteCell id={rec.id} note={rec.note} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
