import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format, subMonths, addMonths, startOfMonth, isSameMonth } from 'date-fns';
import { ChevronLeft, ChevronRight, Download, Search, Calendar } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { ceoAttendanceApi, type CeoAttendanceRecord } from '../../api/ceoAttendance';
import { ceoDepartmentsApi } from '../../api/ceoDepartments';
import { GStatusBadge } from '../../components/ui/GStatusBadge';
import { GAvatar } from '../../components/ui/GAvatar';
import { GSpinner } from '../../components/ui/GSpinner';
import DepartmentIcon from '../../components/ui/GDepartmentIcon';
import '../phase6.css';
import '../tasks.css';

const NOTE_MAX = 30;

export default function CeoAttendance() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [filterDept, setFilterDept]   = useState('all');
  const [filterName, setFilterName]   = useState('');
  const [expandedNotes, setExpandedNotes] = useState<Record<string, boolean>>({});

  const monthParam  = format(currentDate, 'yyyy-MM');
  const now         = new Date();
  const canGoForward = !isSameMonth(currentDate, startOfMonth(now));

  const { data: departments } = useQuery({
    queryKey: ['ceo', 'departments'],
    queryFn:  ceoDepartmentsApi.getDepartments,
  });

  const { data: records, isLoading, error } = useQuery({
    queryKey: ['ceo', 'attendance', monthParam, filterDept],
    queryFn:  () => ceoAttendanceApi.getAttendance({ month: monthParam, departmentId: filterDept }),
  });

  const toggleNote = (id: string) => setExpandedNotes(p => ({ ...p, [id]: !p[id] }));

  const filteredRecords = useMemo(() => {
    if (!records) return [];
    const q = filterName.toLowerCase().trim();
    return q ? records.filter(r => r.user.name.toLowerCase().includes(q)) : records;
  }, [records, filterName]);

  const summary = useMemo(() => {
    let present = 0, late = 0, absent = 0;
    filteredRecords.forEach(r => {
      if (r.status === 'PRESENT') present++;
      if (r.status === 'LATE') late++;
      if (r.status === 'ABSENT') absent++;
    });
    return { present, late, absent };
  }, [filteredRecords]);

  // ── PDF export (logic unchanged) ────────────────────────────────────────────
  const generatePDF = (rows: CeoAttendanceRecord[], filterTitle: string, p: number, l: number, a: number) => {
    if (!rows.length) return;
    const doc     = new jsPDF();
    const monthStr = format(currentDate, 'MMMM yyyy');
    doc.setFontSize(22); doc.setTextColor(15, 23, 42); doc.text('GFix Digital', 14, 22);
    doc.setFontSize(14); doc.setTextColor(100, 116, 139); doc.text('Attendance Report', 14, 32);
    doc.setFontSize(10); doc.setTextColor(15, 23, 42); doc.text(`Period: ${monthStr}`, 14, 42);
    if (filterTitle) doc.text(`Filter: ${filterTitle}`, 14, 48);
    const total = p + l + a;
    const pct   = total > 0 ? Math.round(((p + l) / total) * 100) : 0;
    const sumY  = filterTitle ? 58 : 52;
    doc.setFontSize(11);
    doc.text(`Summary:  ${p} Present  |  ${l} Late  |  ${a} Absent  |  Attendance: ${pct}%`, 14, sumY);
    autoTable(doc, {
      startY: sumY + 6,
      head:   [['Date', 'Member', 'Department', 'Status', 'Check In', 'Check Out', 'Note']],
      body:    rows.map(r => [
        format(new Date(r.date), 'MMM d, yyyy'), r.user.name,
        r.user.department?.name ?? 'None', r.status,
        r.checkIn  ? new Date(r.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—',
        r.checkOut ? new Date(r.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—',
        r.note ?? '—',
      ]),
      theme: 'grid', headStyles: { fillColor: [15, 23, 42] }, styles: { fontSize: 9 },
    });
    doc.save(`GFix_Attendance_${monthStr.replace(' ', '_')}${filterTitle ? '_' + filterTitle.replace(/[^a-zA-Z0-9]/g, '_') : ''}.pdf`);
  };

  const exportAllPDF = () => {
    let title = '';
    if (filterDept !== 'all') title += `Department: ${departments?.find(d => d.id === filterDept)?.name ?? 'Filtered'}`;
    if (filterName.trim()) title += `${title ? ' | ' : ''}User: ${filterName}`;
    generatePDF(filteredRecords, title.trim(), summary.present, summary.late, summary.absent);
  };

  const exportUserPDF = (userId: string, userName: string) => {
    const rows = records?.filter(r => r.user.id === userId) ?? [];
    let p = 0, l = 0, a = 0;
    rows.forEach(r => { if (r.status === 'PRESENT') p++; if (r.status === 'LATE') l++; if (r.status === 'ABSENT') a++; });
    generatePDF(rows, `User: ${userName}`, p, l, a);
  };
  // ── End PDF logic ────────────────────────────────────────────────────────────

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Attendance Reports" />
        <main className="page-area">
          <div className="p6-page p6-page--wide">

            {/* Header */}
            <div className="p6-header">
              <div className="p6-header__left">
                <h1>Attendance Reports</h1>
                <p>Org-wide monthly attendance log with PDF export</p>
              </div>
              <button
                className="tasks-btn tasks-btn--ghost"
                style={{ width: 'auto', height: 34, display: 'flex', alignItems: 'center', gap: 6 }}
                disabled={!filteredRecords.length}
                onClick={exportAllPDF}
              >
                <Download size={14} /> Export PDF
              </button>
            </div>

            {/* Toolbar: month nav + dept filter + name search */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
              {/* Month nav */}
              <div className="month-nav">
                <button className="month-nav__btn" onClick={() => setCurrentDate(d => subMonths(d, 1))}><ChevronLeft size={15} /></button>
                <span className="month-nav__label">{format(currentDate, 'MMMM yyyy')}</span>
                <button className="month-nav__btn" disabled={!canGoForward} onClick={() => canGoForward && setCurrentDate(d => addMonths(d, 1))}><ChevronRight size={15} /></button>
              </div>

              {/* Dept dropdown */}
              <select
                value={filterDept}
                onChange={e => setFilterDept(e.target.value)}
                style={{ height: 32, padding: '0 10px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 6, fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', cursor: 'pointer' }}
              >
                <option value="all">All Departments</option>
                {departments?.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>

              {/* Name search */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 6, padding: '0 10px', height: 32 }}>
                <Search size={13} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
                <input
                  type="text"
                  placeholder="Search member…"
                  value={filterName}
                  onChange={e => setFilterName(e.target.value)}
                  style={{ background: 'none', border: 'none', outline: 'none', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', width: 160 }}
                />
              </div>

              {/* Summary chips */}
              {!isLoading && filteredRecords.length > 0 && (
                <div className="stat-chips">
                  <span className="stat-chip stat-chip--success">{summary.present} Present</span>
                  <span className="stat-chip stat-chip--warning">{summary.late} Late</span>
                  <span className="stat-chip stat-chip--danger">{summary.absent} Absent</span>
                </div>
              )}
            </div>

            {/* Table */}
            <div className="p6-table-wrap">
              {isLoading ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}><GSpinner size="md" /></div>
              ) : error ? (
                <div className="p6-empty">
                  <div className="p6-empty__title" style={{ color: 'var(--danger)' }}>Failed to load records</div>
                </div>
              ) : filteredRecords.length === 0 ? (
                <div className="p6-empty">
                  <div className="p6-empty__icon"><Calendar size={36} /></div>
                  <div className="p6-empty__title">No records</div>
                  <div className="p6-empty__sub">No attendance records found for this period.</div>
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table className="p6-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Member</th>
                        <th>Department</th>
                        <th>Status</th>
                        <th>Check In</th>
                        <th>Check Out</th>
                        <th>Note</th>
                        <th style={{ width: 40 }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRecords.map((r) => {
                        const noteExp = !!expandedNotes[r.id];
                        return (
                          <tr key={r.id} id={`attendance-row-${r.id}`}>
                            <td style={{ fontWeight: 500, whiteSpace: 'nowrap' }}>{format(new Date(r.date), 'MMM d, yyyy')}</td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <GAvatar src={r.user.avatarUrl} name={r.user.name} size="xs" />
                                <span style={{ fontWeight: 500 }}>{r.user.name}</span>
                              </div>
                            </td>
                            <td>
                              {r.user.department ? (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 4, padding: '2px 7px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                  <DepartmentIcon name={r.user.department.name} size={11} className="" />
                                  {r.user.department.name}
                                </span>
                              ) : <span style={{ color: 'var(--text-tertiary)', fontSize: 12, fontStyle: 'italic' }}>—</span>}
                            </td>
                            <td><GStatusBadge status={r.status} /></td>
                            <td className="mono">{r.checkIn  ? format(new Date(r.checkIn),  'h:mm a') : '—'}</td>
                            <td className="mono">{r.checkOut ? format(new Date(r.checkOut), 'h:mm a') : '—'}</td>
                            <td style={{ maxWidth: 200 }}>
                              {r.note ? (
                                r.note.length > NOTE_MAX && !noteExp ? (
                                  <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                                    {r.note.slice(0, NOTE_MAX)}…
                                    <button onClick={() => toggleNote(r.id)} style={{ background: 'none', border: 'none', color: 'var(--accent)', fontSize: 12, cursor: 'pointer', marginLeft: 4 }}>more</button>
                                  </span>
                                ) : (
                                  <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                                    {r.note}
                                    {r.note.length > NOTE_MAX && <button onClick={() => toggleNote(r.id)} style={{ background: 'none', border: 'none', color: 'var(--accent)', fontSize: 12, cursor: 'pointer', marginLeft: 4 }}>less</button>}
                                  </span>
                                )
                              ) : <span style={{ color: 'var(--text-tertiary)', fontStyle: 'italic' }}>—</span>}
                            </td>
                            <td>
                              <button
                                title={`Export ${r.user.name}'s report`}
                                onClick={() => exportUserPDF(r.user.id, r.user.name)}
                                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-tertiary)', padding: 4, borderRadius: 4, display: 'flex', alignItems: 'center' }}
                              >
                                <Download size={13} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
