import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Check, History, Menu, Plus, X } from 'lucide-react';
import { expoApiClient } from '../../api/client';
import { useAuth } from '../../hooks/useAuth';
import './malakand-expo.css';
import ExpoAgreement from './ExpoAgreement';
import { TaskActions, DecisionPanel, CoveragePanel, BudgetPanel, PendingApprovalsQueue } from './ExpoEnhancements';
import { GDatePicker } from '../../components/ui/GDatePicker';
import { GTimePicker } from '../../components/ui/GTimePicker';
import { uploadExpoReference, uploadExpoTaskAttachment } from './expoUpload';
import ExpoNotifications from './ExpoNotifications';

type Role = 'MANAGER' | 'ASSISTANT_MANAGER' | 'LEADER' | 'MEMBER';
type Status = 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE' | 'CANCELLED';
type User = { id: string; name: string; email: string; avatarUrl: string | null };
type Member = { userId: string; role: Role; workstream: string | null; user: User | null; assigned: number; completed: number; agreedAt: string | null; agreementVersion: string | null; agreementText: string | null; workingDays: string[] | null; workStart: string | null; workEnd: string | null; timeZone: string | null; signatureData: string | null; overdueCount: number; removedAt?: string | null; removedReason?: string | null };
type Task = { id: string; title: string; description: string | null; workstream: string; assigneeId: string; status: Status; priority: string; dueDate: string | null; linkUrl: string | null; linkLabel: string | null; submissionUrl: string | null; reviewFeedback: string | null; acceptanceStatus: string; changeRequest: string | null; blockerReason: string | null; blockerRaisedAt: string | null; blockerResolvedAt: string | null };
type Resource = { id: string; title: string; url: string; category: string };
type Expense = { id: string; title: string; amount: number; category: string; status: string; linkUrl: string | null };
type ExpoRequest = { id: string; userId: string; kind: string; reason: string; proofUrl: string | null; startAt: string | null; endAt: string | null; status: string; createdAt: string };
type ExpoMeeting = { id:string; title:string; scheduledAt:string; meetingUrl:string; agenda:string|null; attendances:{userId:string;status:string;note:string|null}[] };
type ExpoSuggestion = { id:string; userId:string; title:string; detail:string; status:string; managerNote:string|null; createdAt:string };
type ExpoTicket = { id:string; userId:string; title:string; detail:string; status:string; managerNote:string|null; updatedAt:string };
type PortalExpoTask = { id:string; title:string; status:string; priority:number; dueDate:string|null; assignee:{id:string;name:string}|null; createdBy:{id:string;name:string} };
type AuditEntry = { id: string; actorId: string; action: string; entityType: string; entityId: string | null; workstream: string | null; detail: string | null; createdAt: string; actor: Pick<User, 'name' | 'email'> | null };
type Data = { me: { role: Role; workstream: string | null; agreedAt: string | null }; agreement: { version: string; text: string }; streams: string[]; members: Member[]; archivedMembers: Member[]; tasks: Task[]; portalTasks: PortalExpoTask[]; resources: Resource[]; expenses: Expense[]; requests: ExpoRequest[]; decisions: { id:string;title:string;detail:string;workstream:string|null;evidenceUrl:string|null;decidedById:string;createdAt:string }[]; budgets: {id:string;workstream:string;amount:number}[]; shiftNeeds:{id:string;workstream:string;day:string;startTime:string;endTime:string;minimumPeople:number}[]; meetings:ExpoMeeting[]; suggestions:ExpoSuggestion[]; tickets:ExpoTicket[]; users: User[]; auditTrail: AuditEntry[]; overall: { total: number; completed: number; overdue: number } };
type WorkspaceCache = { data: Data; updatedAt: number };

// The API is deployed independently from the portal. A partial response or a
// session cache created before a new collection existed must still render.
const normalizeWorkspace = (workspace: Partial<Data>): Data => ({
  ...workspace,
  streams: Array.isArray(workspace.streams) ? workspace.streams : [],
  members: Array.isArray(workspace.members) ? workspace.members : [],
  archivedMembers: Array.isArray(workspace.archivedMembers) ? workspace.archivedMembers : [],
  tasks: Array.isArray(workspace.tasks) ? workspace.tasks : [],
  portalTasks: Array.isArray(workspace.portalTasks) ? workspace.portalTasks : [],
  resources: Array.isArray(workspace.resources) ? workspace.resources : [],
  expenses: Array.isArray(workspace.expenses) ? workspace.expenses : [],
  requests: Array.isArray(workspace.requests) ? workspace.requests : [],
  decisions: Array.isArray(workspace.decisions) ? workspace.decisions : [],
  budgets: Array.isArray(workspace.budgets) ? workspace.budgets : [],
  shiftNeeds: Array.isArray(workspace.shiftNeeds) ? workspace.shiftNeeds : [],
  meetings: Array.isArray(workspace.meetings) ? workspace.meetings : [],
  suggestions: Array.isArray(workspace.suggestions) ? workspace.suggestions : [],
  tickets: Array.isArray(workspace.tickets) ? workspace.tickets : [],
  users: Array.isArray(workspace.users) ? workspace.users : [],
  auditTrail: Array.isArray(workspace.auditTrail) ? workspace.auditTrail : [],
  overall: workspace.overall ?? { total: 0, completed: 0, overdue: 0 },
}) as Data;

const workspaceCacheKey = (userId: string) => `gfix-expo-workspace:${userId}`;
const readWorkspaceCache = (userId?: string): WorkspaceCache | undefined => {
  if (!userId) return undefined;
  try {
    const cached = JSON.parse(sessionStorage.getItem(workspaceCacheKey(userId)) || 'null') as WorkspaceCache | null;
    return cached?.data && Number.isFinite(cached.updatedAt)
      ? { ...cached, data: normalizeWorkspace(cached.data) }
      : undefined;
  } catch { return undefined; }
};
const writeWorkspaceCache = (userId: string | undefined, data: Data) => {
  if (!userId) return;
  try { sessionStorage.setItem(workspaceCacheKey(userId), JSON.stringify({ data, updatedAt: Date.now() })); } catch { /* Storage is optional. */ }
};
const statusLabel: Record<Status, string> = { TODO: 'To do', IN_PROGRESS: 'In progress', REVIEW: 'Pending approval', DONE: 'Done', CANCELLED: 'Cancelled' };
const roleLabel: Record<Role, string> = { MANAGER: 'Manager', ASSISTANT_MANAGER: 'Assistant manager', LEADER: 'Leader', MEMBER: 'Team member' };
const fmt = (date: string | null) => date ? new Date(date).toLocaleString('en-PK', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'No date';
const isLate = (task: Task) => !!task.dueDate && new Date(task.dueDate) < new Date() && task.status !== 'DONE' && task.status !== 'CANCELLED';
const errorText = (e: unknown) => e instanceof Error ? e.message : 'Something went wrong.';

export default function MalakandExpo() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const cachedWorkspace = readWorkspaceCache(user?.id);
  const { data, isLoading, error } = useQuery({
    queryKey: ['malakand-expo', user?.id],
    enabled: !!user,
    initialData: cachedWorkspace?.data,
    initialDataUpdatedAt: cachedWorkspace?.updatedAt,
    staleTime: 2 * 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const workspace = normalizeWorkspace((await expoApiClient.get<Partial<Data>>('/api/expo')).data);
      writeWorkspaceCache(user?.id, workspace);
      return workspace;
    },
  });
  const [tab, setTab] = useState<'overview' | 'tasks' | 'people' | 'coverage' | 'decisions' | 'links' | 'finance' | 'requests' | 'audit' | 'meetings' | 'suggestions' | 'support'>('overview');
  useEffect(() => {
    const requested = new URLSearchParams(location.search).get('tab');
    if (requested && ['overview', 'tasks', 'people', 'coverage', 'decisions', 'links', 'finance', 'requests', 'audit', 'meetings', 'suggestions', 'support'].includes(requested)) setTab(requested as typeof tab);
  }, [location.search]);
  const linkedTaskId = new URLSearchParams(location.search).get('task');
  useEffect(() => {
    if (!linkedTaskId || !data?.tasks?.some(task => task.id === linkedTaskId)) return;
    setTab('tasks');
    const timer = window.setTimeout(() => document.getElementById(`expo-task-${linkedTaskId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120);
    return () => window.clearTimeout(timer);
  }, [linkedTaskId, data?.tasks]);
  const [modal, setModal] = useState<'task' | 'member' | 'link' | 'expense' | 'leave' | 'withdrawal' | 'meeting' | 'suggestion' | 'ticket' | null>(null);
  const [deadlineDate, setDeadlineDate] = useState('');
  const [deadlineTime, setDeadlineTime] = useState('17:00');
  const [referenceFile, setReferenceFile] = useState<File | null>(null);
  const [referenceUploading, setReferenceUploading] = useState(false);
  const [filter, setFilter] = useState('All workstreams');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [feedback, setFeedback] = useState('');
  const mutation = useMutation({ mutationFn: async ({ method, path, body }: { method: 'post' | 'patch' | 'delete'; path: string; body?: object }) => (await expoApiClient[method](path, body)).data, onSuccess: (result: { emailSent?: boolean; notificationSent?: boolean }, variables) => { queryClient.invalidateQueries({ queryKey: ['malakand-expo'] }); setModal(null); if (variables.path === '/api/expo/tasks') { setDeadlineDate(''); setDeadlineTime('17:00'); setReferenceFile(null); } setFeedback(variables.path === '/api/expo/members' ? !result.notificationSent ? 'Member added, but the in-app notification could not be created.' : !result.emailSent ? 'Member added and notified in the portal, but the email could not be sent.' : 'Member added. Email and portal notification sent.' : variables.path === '/api/expo/tasks' ? result.notificationSent ? 'Task assigned. The assignee was notified.' : 'Task assigned, but the instant notification could not be sent.' : 'Saved.'); }, onError: (e) => setFeedback(errorText(e)) });
  const save = (method: 'post' | 'patch' | 'delete', path: string, body?: object) => { setFeedback(''); mutation.mutate({ method, path, body }); };
  const memberMap = useMemo(() => new Map(data?.members?.map(m => [m.userId, m]) ?? []), [data]);
  const visibleTasks = data?.tasks?.filter(t => filter === 'All workstreams' || t.workstream === filter) ?? [];
  const manager = data?.me.role === 'MANAGER';
  const manage = manager || data?.me.role === 'ASSISTANT_MANAGER';
  const leader = data?.me.role === 'LEADER';
  const member = data?.me.role === 'MEMBER';
  const navItems = manager ? ['overview','tasks','people','coverage','decisions','links','finance','meetings','suggestions','support','requests','audit'] : manage ? ['overview','tasks','people','coverage','decisions','links','finance','meetings','suggestions','support','requests'] : leader ? ['overview','tasks','people','coverage','decisions','links','finance','meetings','suggestions','support','requests'] : ['overview','tasks','meetings','suggestions','support','requests'];
  useEffect(() => {
    if (!data) return;
    if (!navItems.includes(tab)) {
      setTab('overview');
      navigate('/malakand-expo?tab=overview', { replace: true });
    }
  }, [data, navItems, tab, navigate]);
  const pct = data?.overall?.total ? Math.round(data.overall.completed / data.overall.total * 100) : 0;
  if (isLoading) return <div className="expo-loading">Preparing the Expo workspace…</div>;
  if (error || !data) return <div className="expo-loading"><p>{errorText(error)}</p><Link to="/">Return to portal</Link></div>;
  if (!data.me.agreedAt) return <ExpoAgreement text={data.agreement.text} version={data.agreement.version}/>;
  return <div className="expo-app">
    <aside className={`expo-rail ${mobileNavOpen ? 'expo-rail--open' : ''}`}>
      <div className="expo-brand-row"><Link to="/" className="expo-back"><ArrowLeft size={16} /> Portal</Link><img className="expo-mark" src="/pwa-icon.png" alt="GFix Digital"/><button className="expo-menu-toggle" type="button" onClick={() => setMobileNavOpen(open => !open)} aria-expanded={mobileNavOpen} aria-controls="expo-navigation" aria-label={mobileNavOpen ? 'Close Expo navigation' : 'Open Expo navigation'}>{mobileNavOpen ? <X size={20}/> : <Menu size={20}/>}</button></div>
      <div className="expo-rail-label">MALAKAND / OPERATIONS</div>
      <nav id="expo-navigation" aria-label="Expo sections">
        {(navItems as typeof tab[]).map((item, index) => <button key={item} className={tab === item ? 'active' : ''} onClick={() => { setTab(item); navigate(`/malakand-expo?tab=${item}`, { replace: true }); setMobileNavOpen(false); }}><span className="expo-nav-index">{String(index + 1).padStart(2,'0')}</span>{item === 'links' ? 'Links & files' : item === 'people' && leader ? 'My team' : item === 'tasks' && member ? 'My tasks' : item === 'audit' ? 'Audit log' : item === 'support' ? 'Support tickets' : item[0].toUpperCase() + item.slice(1)}<span className="expo-nav-arrow">↗</span></button>)}
      </nav>
      <div className="expo-rail-bottom"><span>YOUR ACCESS</span><strong>{roleLabel[data.me.role]}</strong>{data.me.workstream && <small>{data.me.workstream}</small>}</div>
    </aside>
    <main className="expo-main">
      <header className="expo-top"><span>GFIX / SPECIAL PROJECTS / MALAKAND EXPO</span><div className="expo-top-actions"><span>{user?.name}</span><ExpoNotifications/></div></header>
      {feedback && <div className="expo-feedback" role="status">{feedback}<button onClick={() => setFeedback('')} aria-label="Dismiss"><X size={14}/></button></div>}
      <div className="expo-tab-panel" key={tab}>
      {tab === 'overview' && <>
        <section className="expo-title"><div><div className="expo-eyebrow">&nbsp;&nbsp;EVENT COMMAND CENTER</div><h1>Malakand<br/><em>Expo.</em></h1><p>One place for every deadline, decision and deliverable.</p></div><div className="expo-edition"><span>PROJECT / 001</span><strong>Built to move<br/>the whole event.</strong><span>OPERATIONS DESK — 2026</span></div></section>
        <div className="expo-section-heading"><div><span>01 / THE PICTURE</span><h2>{member ? 'My progress' : leader ? 'My team progress' : manage && !manager ? 'Operations progress' : 'Where we stand'}</h2></div>{(manage || leader) && <button className="expo-action" onClick={() => setModal('task')}><Plus size={16}/> New task</button>}</div>
        <div className="expo-stats"><div className="expo-stat expo-stat-primary"><span>{member ? 'MY COMPLETION' : leader ? 'TEAM COMPLETION' : 'EVENT READINESS'}</span><strong>{pct}<sup>%</sup></strong><div className="expo-progress"><i style={{width:`${pct}%`}}/></div><small>{data.overall.completed} of {data.overall.total} deliverables complete</small></div><div className="expo-stat"><span>OPEN WORK</span><strong>{data.overall.total - data.overall.completed}</strong><small>{member ? 'My tasks still in motion' : leader ? 'Team tasks still in motion' : 'Tasks still in motion'}</small></div><div className="expo-stat"><span>NEEDS ATTENTION</span><strong>{data.overall.overdue}</strong><small>Past their deadline</small></div></div>
        {!member && <><div className="expo-section-heading"><div><span>02 / WORKSTREAMS</span><h2>{leader ? 'Your department' : 'The moving parts'}</h2></div></div>
        <div className="expo-streams">{data.streams.map((stream, i) => { const ts = data.tasks.filter(t => t.workstream === stream); const done = ts.filter(t => t.status === 'DONE').length; const lead = data.members.find(m => m.role === 'LEADER' && m.workstream === stream); return <button key={stream} onClick={() => {setFilter(stream);setTab('tasks');navigate('/malakand-expo?tab=tasks')}}><span className="expo-stream-number">0{i+1}</span><span className="expo-stream-name">{stream}<small>{lead?.user?.name ?? 'Lead unassigned'}</small></span><span className="expo-stream-count">{done}/{ts.length}</span><span className="expo-stream-line"><i style={{width:ts.length ? `${done/ts.length*100}%` : '0%'}}/></span><ArrowUpRight size={18}/></button> })}</div></>}
        <div className="expo-section-heading"><div><span>03 / NEXT UP</span><h2>Immediate priorities</h2></div><button className="expo-text-action" onClick={() => {setTab('tasks');navigate('/malakand-expo?tab=tasks')}}>All tasks <ArrowUpRight size={15}/></button></div>
        <TaskTable tasks={data.tasks.filter(t => t.status !== 'DONE').slice(0, 6)} memberMap={memberMap} userId={user?.id||''} role={data.me.role} myStream={data.me.workstream}/>
      </>}
      {tab === 'tasks' && <><div className="expo-section-heading"><div><span>DELIVERABLE REGISTER</span><h2>Tasks & deadlines</h2></div></div><section className="expo-portal-task-register"><div><span>PORTAL TASK WORKFLOW</span><h3>Malakand Expo tasks</h3><p>Leaders create Expo work from the standard portal task page. Members complete it in My Tasks using the familiar workflow.</p></div><div className="expo-record-list">{data.portalTasks.map(task => <article key={task.id}><div className="expo-record-meta">{task.assignee?.name || 'Unassigned'} / {task.status.replaceAll('_', ' ')} / Due {fmt(task.dueDate)}</div><h3>{task.title}</h3><p>Assigned by {task.createdBy.name}</p></article>)}{!data.portalTasks.length && <div className="expo-empty">No portal Expo tasks have been created yet.</div>}</div></section><div className="expo-section-heading expo-legacy-task-heading"><div><span>LEGACY REGISTER</span><h2>Previous Expo tasks</h2></div></div><div className="expo-toolbar"><label className="expo-workstream-filter"><span>Workstream</span><select aria-label="Filter legacy tasks by workstream" value={filter} onChange={e => setFilter(e.target.value)}><option>All workstreams</option>{data.streams.map(s => <option key={s}>{s}</option>)}</select></label><span>{visibleTasks.length} previous deliverables</span></div><TaskTable tasks={linkedTaskId ? data.tasks.filter(task => task.id === linkedTaskId) : visibleTasks} memberMap={memberMap} userId={user?.id||''} role={data.me.role} myStream={data.me.workstream} linkedTaskId={linkedTaskId}/></>}
      {tab === 'coverage' && <CoveragePanel needs={data.shiftNeeds} members={data.members} streams={data.streams} role={data.me.role}/>}
      {tab === 'decisions' && <DecisionPanel decisions={data.decisions} streams={data.streams} role={data.me.role} myStream={data.me.workstream} members={data.members}/>}
      {tab === 'people' && <><div className="expo-section-heading"><div><span>THE CREW</span><h2>{leader ? 'My team' : 'People & progress'}</h2></div>{manager && <button className="expo-action" onClick={() => setModal('member')}><Plus size={16}/> Add member</button>}</div><div className="expo-people-head"><span>PERSON / ROLE</span><span>WORKSTREAM</span><span>COMPLETED</span><span>PROGRESS</span></div>{data.members.map(m => <div key={m.userId}><div className="expo-person"><div className="expo-person-name"><span className="expo-avatar">{m.user?.name?.slice(0,1) ?? '?'}</span><div><strong>{m.user?.name ?? 'Unknown'}</strong><small>{roleLabel[m.role]}</small></div></div><span>{m.workstream ?? 'Event wide'}</span><span>{m.completed} / {m.assigned}</span><div className="expo-person-progress"><div><i style={{width:m.assigned ? `${m.completed/m.assigned*100}%` : '0%'}}/></div><strong>{m.assigned ? Math.round(m.completed/m.assigned*100) : 0}%</strong>{manager && m.userId !== user?.id && <button title="Remove member" onClick={() => { if (window.confirm(`Remove ${m.user?.name ?? 'this member'} from Expo?`)) save('delete', `/api/expo/members/${m.userId}`) }}><X size={15}/></button>}</div></div>{manage && <details className="expo-person-details"><summary>Agreement & availability <span>{m.agreedAt ? 'Signed' : 'Awaiting signature'} · {m.overdueCount}/3 missed deadlines</span></summary>{m.agreedAt ? <div><p>{m.workingDays?.join(', ')} · {m.workStart}–{m.workEnd} · {m.timeZone}</p><p>Signed {new Date(m.agreedAt).toLocaleString()} · Version {m.agreementVersion ?? 'Unknown'}</p>{m.agreementText && <p className="expo-agreement-copy">{m.agreementText}</p>}{m.signatureData && <img src={m.signatureData} alt={`${m.user?.name} signature`}/>}</div> : <p>Agreement not yet signed.</p>}</details>}</div>)}{!data.members.length && <div className="expo-empty">No members yet. Add the event crew to get started.</div>}{manager && data.archivedMembers?.length > 0 && <><div className="expo-section-heading"><div><span>RECORDS</span><h2>Archived agreements</h2></div></div><div className="expo-record-list">{data.archivedMembers.map(m=><article key={m.userId}><div className="expo-record-meta">{m.workstream ?? 'Event wide'} / {m.removedAt ? new Date(m.removedAt).toLocaleDateString() : 'Removed'}</div><h3>{m.user?.name ?? m.user?.email ?? 'Former member'}</h3><p>{m.removedReason ?? 'Removed from project'} · Agreement version {m.agreementVersion ?? 'Unknown'}</p>{m.agreementText && <p>{m.agreementText}</p>}{m.signatureData && <img className="expo-archived-signature" src={m.signatureData} alt={`${m.user?.name ?? 'Former member'} signature`}/>}</article>)}</div></>}</>}
      {tab === 'requests' && <><div className="expo-section-heading"><div><span>AVAILABILITY & EXIT</span><h2>Requests</h2></div><div className="expo-request-actions"><button className="expo-action" onClick={()=>setModal('leave')}>Request leave</button><button className="expo-text-action" onClick={()=>setModal('withdrawal')}>Withdraw from project</button></div></div><p className="expo-note">Planned leave must be requested at least 24 hours in advance. Withdrawal requests need a clear reason and supporting link.</p>{data.requests.map(r=><div className="expo-request" key={r.id}><div><span>{r.kind} / {r.status}</span><strong>{memberMap.get(r.userId)?.user?.name ?? (r.userId===user?.id?'You':'Member')}</strong><p>{r.reason}</p>{r.startAt && <small>{new Date(r.startAt).toLocaleString()} – {r.endAt && new Date(r.endAt).toLocaleString()}</small>}{r.proofUrl && <a href={r.proofUrl} target="_blank" rel="noopener noreferrer">Supporting link ↗</a>}</div>{manager && r.status==='PENDING' && <div className="expo-decisions"><button onClick={()=>save('patch',`/api/expo/requests/${r.id}`,{status:'APPROVED'})}>Approve</button><button onClick={()=>save('patch',`/api/expo/requests/${r.id}`,{status:'REJECTED'})}>Reject</button></div>}</div>)}{!data.requests.length && <div className="expo-empty">No requests submitted.</div>}</>}
      {tab === 'audit' && manager && <AuditTrail entries={data.auditTrail ?? []} />}
      {tab === 'meetings' && <><div className="expo-section-heading"><div><span>WEEKEND PROJECT RHYTHM</span><h2>Meetings</h2></div>{manage && <button className="expo-action" onClick={()=>setModal('meeting')}><Plus size={16}/> Schedule meeting</button>}</div><p className="expo-note">Meeting links are shared in the Expo notifications and project Slack channel. Saturday and Sunday participation is part of the signed project agreement.</p><div className="expo-record-list">{data.meetings.map(meeting=><article key={meeting.id}><div className="expo-record-meta">{new Date(meeting.scheduledAt).toLocaleString('en-PK')} / {meeting.attendances.filter(a=>a.status==='PRESENT').length} present</div><h3>{meeting.title}</h3><p>{meeting.agenda||'No agenda recorded.'}</p><a href={meeting.meetingUrl} target="_blank" rel="noopener noreferrer">Join meeting <ArrowUpRight size={13}/></a>{manage&&<button className="expo-inline-link" onClick={()=>{const records=data.members.map(m=>({userId:m.userId,status:meeting.attendances.find(a=>a.userId===m.userId)?.status||'PRESENT'}));expoApiClient.put(`/api/expo/meetings/${meeting.id}/attendance`,{records}).then(()=>queryClient.invalidateQueries({queryKey:['malakand-expo']}))}}>Mark attendance</button>}{manage&&<button className="expo-inline-link" onClick={()=>save('delete',`/api/expo/meetings/${meeting.id}`)}>Remove</button>}</article>)}{!data.meetings.length&&<div className="expo-empty">No meeting has been scheduled.</div>}</div></>}
      {tab === 'suggestions' && <><div className="expo-section-heading"><div><span>CONTINUOUS IMPROVEMENT</span><h2>Suggestions</h2></div><button className="expo-action" onClick={()=>setModal('suggestion')}><Plus size={16}/> Share suggestion</button></div><p className="expo-note">Share a practical idea for the event, quality, performance or workflow. Managers review and record the outcome here.</p><div className="expo-record-list">{data.suggestions.map(s=><article key={s.id}><div className="expo-record-meta">{s.status} / {new Date(s.createdAt).toLocaleDateString()}</div><h3>{s.title}</h3><p>{s.detail}</p>{s.managerNote&&<p><b>Manager note:</b> {s.managerNote}</p>}{manager&&<div className="expo-decisions"><button onClick={()=>save('patch',`/api/expo/suggestions/${s.id}`,{status:'APPROVED',managerNote:'Approved for implementation. Thank you for the contribution.'})}>Approve</button><button onClick={()=>save('patch',`/api/expo/suggestions/${s.id}`,{status:'IN_PROGRESS',managerNote:'Under review for implementation.'})}>Start review</button><button onClick={()=>save('patch',`/api/expo/suggestions/${s.id}`,{status:'DECLINED',managerNote:'Not selected for this project stage.'})}>Decline</button></div>}</article>)}{!data.suggestions.length&&<div className="expo-empty">No suggestions submitted yet.</div>}</div></>}
      {tab === 'support' && <><div className="expo-section-heading"><div><span>PROJECT HELP DESK</span><h2>Support tickets</h2></div>{!manage&&<button className="expo-action" onClick={()=>setModal('ticket')}><Plus size={16}/> New ticket</button>}</div><p className="expo-note">Use a ticket for a project blocker, access issue, or question that needs manager support. Updates create an in-app notification.</p><div className="expo-record-list">{data.tickets.map(ticket=><article key={ticket.id}><div className="expo-record-meta">{ticket.status} / updated {new Date(ticket.updatedAt).toLocaleDateString()}</div><h3>{ticket.title}</h3><p>{ticket.detail}</p>{ticket.managerNote&&<p><b>Management note:</b> {ticket.managerNote}</p>}{manage&&<div className="expo-decisions"><button onClick={()=>save('patch',`/api/expo/tickets/${ticket.id}`,{status:'IN_PROGRESS',managerNote:'We are reviewing your request.'})}>Start</button><button onClick={()=>save('patch',`/api/expo/tickets/${ticket.id}`,{status:'RESOLVED',managerNote:'Resolved. Please check the project workspace.'})}>Resolve</button></div>}</article>)}{!data.tickets.length&&<div className="expo-empty">No support tickets yet.</div>}</div></>}
      {tab === 'links' && <><div className="expo-section-heading"><div><span>SHARED REFERENCES</span><h2>Links & files</h2></div>{manage && <button className="expo-action" onClick={() => setModal('link')}><Plus size={16}/> Add reference</button>}</div><p className="expo-note">Share an external link or a project file. Uploaded reference files are checked and stored externally; approved formats are TXT, DOC, DOCX, XLS and PDF up to 20 MB.</p><div className="expo-link-list">{data.resources.map(r => <a key={r.id} href={r.url} target="_blank" rel="noopener noreferrer"><span>{r.category}</span><strong>{r.title}</strong><ArrowUpRight size={20}/></a>)}{!data.resources.length && <div className="expo-empty">No links or files shared yet.</div>}</div></>}
      {tab === 'finance' && (manage || leader) && <><div className="expo-section-heading"><div><span>BUDGET DESK</span><h2>{manager ? 'Finance register' : 'My expense requests'}</h2></div><button className="expo-action" onClick={() => setModal('expense')}><Plus size={16}/> Add expense</button></div><div className="expo-finance-total"><span>REGISTERED TOTAL</span><strong>PKR {data.expenses.reduce((sum,e) => sum+e.amount,0).toLocaleString('en-PK')}</strong><small>{manager ? 'Pending and approved entries' : 'Your submitted requests'}</small></div><div className="expo-expense-head"><span>ITEM</span><span>CATEGORY</span><span>AMOUNT</span><span>STATUS</span></div>{data.expenses.map(e => <div className="expo-expense" key={e.id}><div><strong>{e.title}</strong>{e.linkUrl && <a href={e.linkUrl} target="_blank" rel="noopener noreferrer">Evidence <ArrowUpRight size={13}/></a>}</div><span>{e.category}</span><strong>PKR {e.amount.toLocaleString('en-PK')}</strong><div><span className={`expo-pill ${e.status.toLowerCase()}`}>{e.status}</span>{manager && e.status === 'PENDING' && <div className="expo-decisions"><button onClick={() => save('patch', `/api/expo/expenses/${e.id}`, {status:'APPROVED',reviewReason:'Approved by manager.'})}>Approve</button><button onClick={() => save('patch', `/api/expo/expenses/${e.id}`, {status:'REJECTED',reviewReason:'Rejected by manager.'})}>Reject</button></div>}</div></div>)}{!data.expenses.length && <div className="expo-empty">No finance entries yet.</div>}{manager&&<BudgetPanel budgets={data.budgets} expenses={data.expenses} streams={data.streams} role={data.me.role}/>}</>}
      </div>
      <footer className="expo-footer"><span>GFIX × MALAKAND EXPO</span><span>OPERATIONS WORKSPACE</span></footer>
    </main>
      {modal && <div className="expo-modal-backdrop" onMouseDown={e => {if(e.target === e.currentTarget)setModal(null)}}><div className="expo-modal"><button className="expo-close" onClick={() => setModal(null)} aria-label="Close"><X size={19}/></button><span className="expo-modal-kicker">MALAKAND EXPO / NEW ENTRY</span><h2>{modal === 'task' ? 'Assign a task' : modal === 'member' ? 'Add to the crew' : modal === 'link' ? 'Share a reference' : modal === 'expense' ? 'Record an expense' : modal === 'meeting' ? 'Schedule meeting' : modal === 'suggestion' ? 'Share a suggestion' : modal === 'ticket' ? 'Open support ticket' : modal === 'leave' ? 'Request leave' : 'Request withdrawal'}</h2><form onSubmit={async e => {e.preventDefault(); const form = new FormData(e.currentTarget); const body = Object.fromEntries(form.entries()); if(modal==='leave'||modal==='withdrawal') body.kind=modal==='leave'?'LEAVE':'WITHDRAWAL'; if (modal === 'leave' || modal === 'meeting') body.scheduledAt ? body.scheduledAt = new Date(String(body.scheduledAt)).toISOString() : (body.startAt = new Date(String(body.startAt)).toISOString(), body.endAt = new Date(String(body.endAt)).toISOString()); if (modal === 'task') body.dueDate = deadlineDate ? new Date(`${deadlineDate}T${deadlineTime || '17:00'}`).toISOString() : ''; if ((modal === 'task' || modal === 'link') && referenceFile) { setReferenceUploading(true); try { const uploaded = modal === 'task' ? await uploadExpoTaskAttachment(referenceFile) : await uploadExpoReference(referenceFile); if (modal === 'task') { body.linkUrl = uploaded.url; body.linkLabel = uploaded.name; } else body.url = uploaded.url; } catch (error) { setFeedback(errorText(error)); setReferenceUploading(false); return; } setReferenceUploading(false); } if (modal === 'link' && !body.url) { setFeedback('Paste a web address or attach a supported file.'); return; } save('post', `/api/expo/${modal === 'task' ? 'tasks' : modal === 'member' ? 'members' : modal === 'link' ? 'resources' : modal === 'expense' ? 'expenses' : modal === 'meeting' ? 'meetings' : modal === 'suggestion' ? 'suggestions' : modal === 'ticket' ? 'tickets' : 'requests'}`, body)}}>
      {modal === 'task' && <><Field name="title" label="Task title" required/><Field name="description" label="Brief / expected outcome" multiline/><div className="expo-form-row"><Select name="workstream" label="Workstream" values={leader && data.me.workstream ? [data.me.workstream] : data.streams}/><label>Assign to <select name="assigneeId" required><option value="">Select person</option>{data.members.filter(m => !leader || m.workstream === data.me.workstream).map(m => <option value={m.userId} key={m.userId}>{m.user?.name}</option>)}</select></label></div><div className="expo-form-row expo-deadline-row"><GDatePicker label="Deadline date" value={deadlineDate} onChange={setDeadlineDate} placeholder="Choose a date"/><GTimePicker label="Deadline time" value={deadlineTime} onChange={setDeadlineTime}/></div><Select name="priority" label="Priority" values={['NORMAL','LOW','HIGH','URGENT']}/><Field name="linkUrl" label="Reference link (optional)" type="url" placeholder="https://"/><div className="expo-file-field"><span>Or attach a task file or image</span><input type="file" accept="image/jpeg,image/png,image/webp,.txt,.docx,.doc,.xls,.pdf" onChange={e => setReferenceFile(e.target.files?.[0] ?? null)}/><small>JPG, PNG, WebP, TXT, DOCX, DOC, XLS or PDF · Up to 10 MB. A selected attachment takes the place of the link.</small></div><Field name="linkLabel" label="Link label (optional)"/></>}
      {modal === 'member' && <><label>Portal user <select name="userId" required><option value="">Choose a person</option>{data.users.filter(u => !memberMap.has(u.id)).map(u => <option value={u.id} key={u.id}>{u.name} — {u.email}</option>)}</select></label><Select name="role" label="Expo role" values={['MANAGER','ASSISTANT_MANAGER','LEADER','MEMBER']}/><Select name="workstream" label="Workstream" values={['',...data.streams]}/></>}
      {modal === 'link' && <><Field name="title" label="Reference title" required/><Field name="url" label="Web address" type="url" placeholder="https://"/><div className="expo-file-field"><span>Or attach a reference file</span><input type="file" accept=".txt,.docx,.doc,.xls,.pdf" onChange={e => setReferenceFile(e.target.files?.[0] ?? null)}/><small>TXT, DOCX, DOC, XLS or PDF · Up to 20 MB. A selected file takes the place of the link.</small></div><Select name="category" label="Category" values={manager ? ['General',...data.streams] : ['General',...data.streams.filter(s => s !== 'Finance')]}/></>}
      {modal === 'expense' && <><Field name="title" label="Expense title" required/><div className="expo-form-row"><Field name="amount" label="Amount / PKR" type="number" required/><Select name="category" label="Category" values={data.streams}/></div><Field name="linkUrl" label="Invoice or evidence link (optional)" type="url" placeholder="https://"/></>}
      {modal === 'meeting' && <><Field name="title" label="Meeting title" required/><Field name="scheduledAt" label="Date and time" type="datetime-local" required/><Field name="meetingUrl" label="Meeting link" type="url" required placeholder="https://"/><Field name="agenda" label="Agenda" multiline/></>}
      {modal === 'suggestion' && <><Field name="title" label="Suggestion title" required/><Field name="detail" label="Your suggestion" multiline required/></>}
      {modal === 'ticket' && <><Field name="title" label="What do you need help with?" required/><Field name="detail" label="Details" multiline required/></>}
      {modal === 'leave' && <><Field name="startAt" label="Leave starts" type="datetime-local" required/><Field name="endAt" label="Leave ends" type="datetime-local" required/><Field name="reason" label="Reason (at least 30 characters)" multiline required/><Field name="proofUrl" label="Supporting link (optional)" type="url" placeholder="https://"/></>}
      {modal === 'withdrawal' && <><p className="expo-note">Explain the reason for leaving the project clearly. A manager will review it.</p><Field name="reason" label="Reason (at least 30 characters)" multiline required/><Field name="proofUrl" label="Supporting link" type="url" required placeholder="https://"/></>}
      {feedback && <p role="alert" style={{color:'#9a3e34',margin:0}}>{feedback}</p>}<button className="expo-submit" disabled={mutation.isPending || referenceUploading}>{mutation.isPending || referenceUploading ? 'Saving…' : 'Save entry'} <ArrowUpRight size={17}/></button></form></div></div>}
  </div>;
}

function Field({name,label,type='text',required,placeholder,multiline}:{name:string;label:string;type?:string;required?:boolean;placeholder?:string;multiline?:boolean}) { return <label>{label}{multiline ? <textarea name={name} rows={3} required={required}/> : <input name={name} type={type} required={required} placeholder={placeholder} min={type==='number' ? '0.01' : undefined} step={type==='number' ? '0.01' : undefined}/>}</label> }
function Select({name,label,values}:{name:string;label:string;values:string[]}) {return <label>{label}<select name={name}>{values.map(v => <option value={v} key={v}>{v || 'None'}</option>)}</select></label>}
function AuditTrail({ entries }: { entries: AuditEntry[] }) {
  const [workstream, setWorkstream] = useState('All workstreams');
  const shown = entries.filter(entry => workstream === 'All workstreams' || entry.workstream === workstream);
  const streams = [...new Set(entries.map(entry => entry.workstream).filter((stream): stream is string => !!stream))].sort();
  const label = (action: string) => action.replace(/^TASK_/, '').replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase());
  return <><div className="expo-section-heading"><div><span>MANAGER CONTROL RECORD</span><h2>Audit log</h2></div><History size={24} aria-hidden="true"/></div><p className="expo-note">A time-stamped record of task movement, assignments, approvals, people, finance, links, decisions, coverage and requests.</p><div className="expo-toolbar expo-audit-toolbar"><label className="expo-workstream-filter"><span>Workstream</span><select value={workstream} onChange={event => setWorkstream(event.target.value)}><option>All workstreams</option>{streams.map(stream => <option key={stream}>{stream}</option>)}</select></label><span>{shown.length} recorded actions</span></div><ol className="expo-audit-list">{shown.map(entry => <li key={entry.id}><time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' })}</time><div><span>{entry.entityType}{entry.workstream ? ` / ${entry.workstream}` : ''}</span><strong>{label(entry.action)}</strong><p>{entry.detail || 'No additional details recorded.'}</p></div><small>{entry.actor?.name || entry.actor?.email || 'Former portal user'}</small></li>)}{!shown.length && <li className="expo-empty">No actions are recorded for this filter yet.</li>}</ol></>;
}
function TaskDescription({ description }: { description: string }) {
  const [expanded, setExpanded] = useState(false);
  const canExpand = description.length > 150;
  return <div className="expo-task-description"><p className={expanded ? 'is-expanded' : ''}>{description}</p>{canExpand && <button type="button" onClick={() => setExpanded(value => !value)} aria-expanded={expanded}>{expanded ? 'Show less' : 'Show more'} <ArrowUpRight size={13}/></button>}</div>;
}

function TaskTable({tasks,memberMap,userId,role,myStream,linkedTaskId}:{tasks:Task[];memberMap:Map<string,Member>;userId:string;role:Role;myStream:string|null;linkedTaskId?:string|null}) {
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const lanes: { label: string; tone: string; tasks: Task[] }[] = [
    { label: 'Overdue', tone: 'overdue', tasks: tasks.filter(task => isLate(task)) },
    { label: 'To do', tone: 'todo', tasks: tasks.filter(task => task.status === 'TODO' && !isLate(task)) },
    { label: 'In progress', tone: 'progress', tasks: tasks.filter(task => task.status === 'IN_PROGRESS' && !isLate(task)) },
    { label: 'Pending approval', tone: 'review', tasks: tasks.filter(task => task.status === 'REVIEW' && !isLate(task)) },
    { label: 'Completed', tone: 'done', tasks: tasks.filter(task => task.status === 'DONE') },
    { label: 'Cancelled', tone: 'cancelled', tasks: tasks.filter(task => task.status === 'CANCELLED') },
  ];
  return <><div className="expo-task-board">{lanes.map(lane => <section className={`expo-task-lane expo-task-lane--${lane.tone}`} key={lane.label}><header><span>{lane.label}</span><strong>{lane.tasks.length}</strong></header><div>{lane.tasks.map(task => <button type="button" id={`expo-task-${task.id}`} className={`expo-task-card ${linkedTaskId === task.id ? 'expo-task--linked' : ''}`} key={task.id} onClick={() => setSelectedTask(task)}><span className="expo-task-stream">{task.workstream} / {task.priority}{task.blockerRaisedAt&&!task.blockerResolvedAt?' / BLOCKED':''}</span><b>{task.title}</b><small>{memberMap.get(task.assigneeId)?.user?.name ?? 'Unknown'} · <time className={isLate(task) ? 'expo-late' : ''}>{fmt(task.dueDate)}</time></small></button>)}{!lane.tasks.length && <p className="expo-task-lane-empty">No tasks</p>}</div></section>)}</div>{!tasks.length && <div className="expo-empty"><Check size={20}/> Nothing here yet.</div>}{selectedTask && <div className="expo-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setSelectedTask(null); }}><article className="expo-modal expo-task-detail"><button className="expo-close" onClick={() => setSelectedTask(null)} aria-label="Close task"><X size={18}/></button><span className="expo-modal-kicker">{selectedTask.workstream} / {selectedTask.priority}</span><h2>{selectedTask.title}</h2><div className="expo-task-detail-meta"><span>{memberMap.get(selectedTask.assigneeId)?.user?.name ?? 'Unknown'}</span><span className={isLate(selectedTask) ? 'expo-late' : ''}>{fmt(selectedTask.dueDate)}</span><span className={`expo-task-state expo-task-state--${selectedTask.status.toLowerCase()}`}>{statusLabel[selectedTask.status]}</span></div>{selectedTask.description && <div className="expo-task-full-description">{selectedTask.description}</div>}{selectedTask.linkUrl && <a href={selectedTask.linkUrl} target="_blank" rel="noopener noreferrer">{selectedTask.linkLabel || 'Open task attachment'} <ArrowUpRight size={13}/></a>}<TaskActions task={selectedTask} userId={userId} role={role} myStream={myStream} memberMap={memberMap}/></article></div>}</>
}
