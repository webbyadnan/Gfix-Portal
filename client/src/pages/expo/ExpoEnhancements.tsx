import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Plus, X } from 'lucide-react';
import { expoApiClient } from '../../api/client';
import { uploadExpoTaskAttachment } from './expoUpload';
import { GDatePicker } from '../../components/ui/GDatePicker';
import { GTimePicker } from '../../components/ui/GTimePicker';

type TaskEvent = { id: string; actorId: string; action: string; detail: string | null; createdAt: string };
type TaskActionTask = { id: string; title: string; description: string | null; dueDate: string | null; assigneeId: string; workstream: string; status: string; submissionUrl: string | null; reviewFeedback: string | null; acceptanceStatus: string; changeRequest: string | null; blockerReason: string | null; blockerRaisedAt: string | null; blockerResolvedAt: string | null; events?: TaskEvent[] };
type Member = { userId: string; workstream: string | null; workingDays: string[] | null; workStart: string | null; workEnd: string | null; user: { name: string } | null };
type Decision = { id: string; title: string; detail: string; workstream: string | null; evidenceUrl: string | null; decidedById: string; createdAt: string };
type ShiftNeed = { id: string; workstream: string; day: string; startTime: string; endTime: string; minimumPeople: number };
type Budget = { id: string; workstream: string; amount: number };
type Expense = { amount: number; category: string; status: string };
const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const message = (e: unknown) => e instanceof Error ? e.message : 'Action failed.';

export function TaskActions({ task, userId, role, myStream, memberMap }: { task: TaskActionTask; userId: string; role: string; myStream: string | null; memberMap?: Map<string, { user?: { name?: string } | null }> }) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const initialDeadline = task.dueDate ? new Date(task.dueDate) : null;
  const [dueDate, setDueDate] = useState(initialDeadline ? `${initialDeadline.getFullYear()}-${String(initialDeadline.getMonth()+1).padStart(2,'0')}-${String(initialDeadline.getDate()).padStart(2,'0')}` : '');
  const [dueTime, setDueTime] = useState(initialDeadline ? `${String(initialDeadline.getHours()).padStart(2,'0')}:${String(initialDeadline.getMinutes()).padStart(2,'0')}` : '17:00');
  const [description, setDescription] = useState(task.description || '');
  const [submissionUrl, setSubmissionUrl] = useState(task.submissionUrl || '');
  const [submissionFile, setSubmissionFile] = useState<File | null>(null);
  const [reviewReason, setReviewReason] = useState('');
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const mine = task.assigneeId === userId;
  const lead = task.assigneeId !== userId && (role === 'MANAGER' || role === 'ASSISTANT_MANAGER' || role === 'LEADER' && myStream === task.workstream);
  const updateTaskLocally = (patch: Record<string, unknown>) => client.setQueriesData({ queryKey: ['malakand-expo'] }, (workspace: { tasks?: TaskActionTask[] } | undefined) => workspace ? { ...workspace, tasks: workspace.tasks?.map(item => item.id === task.id ? { ...item, ...patch } : item) } : workspace);
  const act = async (method:'post'|'patch', path:string, data:Record<string, unknown>) => {
    setBusy(true); setError('');
    const snapshots = client.getQueriesData({ queryKey: ['malakand-expo'] });
    const now = new Date().toISOString();
    if (path.endsWith('/status')) updateTaskLocally(data);
    else if (path.endsWith('/acceptance')) updateTaskLocally(method === 'post' ? { acceptanceStatus: data.decision } : { ...data, acceptanceStatus: 'PENDING', changeRequest: null });
    else if (path.endsWith('/blocker')) updateTaskLocally(method === 'post' ? { blockerReason: data.reason, blockerRaisedAt: now, blockerResolvedAt: null } : { blockerResolvedAt: now });
    try { await expoApiClient[method](path,data); await client.invalidateQueries({queryKey:['malakand-expo']}); setReason(''); }
    catch(e) { snapshots.forEach(([key, value]) => client.setQueryData(key, value)); setError(message(e)); }
    finally { setBusy(false); }
  };
  const submitForReview = async () => {
    setBusy(true); setError('');
    const snapshots = client.getQueriesData({ queryKey: ['malakand-expo'] });
    try {
      const evidence = submissionFile ? (await uploadExpoTaskAttachment(submissionFile)).url : submissionUrl;
      updateTaskLocally({ status: 'REVIEW', submissionUrl: evidence });
      await expoApiClient.patch(`/api/expo/tasks/${task.id}/status`, { status: 'REVIEW', submissionUrl: evidence });
      await client.invalidateQueries({ queryKey: ['malakand-expo'] });
      setSubmissionFile(null);
    } catch (error) { snapshots.forEach(([key, value]) => client.setQueryData(key, value)); setError(message(error)); }
    finally { setBusy(false); }
  };
  const postComment = async () => {
    if (!comment.trim()) return;
    setBusy(true); setError('');
    try {
      await expoApiClient.post(`/api/expo/tasks/${task.id}/comments`, { comment: comment.trim() });
      setComment('');
      await client.invalidateQueries({ queryKey: ['malakand-expo'] });
    } catch (error) { setError(message(error)); }
    finally { setBusy(false); }
  };
  return <div className="expo-task-actions"><button type="button" className="expo-inline-link" onClick={()=>setOpen(v=>!v)}>{open?'Hide actions':'Task actions'} <ArrowUpRight size={13}/></button>{open && <div className="expo-task-action-body">
    <p><b>Assignment:</b> {task.acceptanceStatus === 'ACCEPTED' ? 'Accepted' : task.acceptanceStatus === 'CHANGE_REQUESTED' ? 'Change requested' : 'Awaiting acceptance'}</p>
    {(role === 'MANAGER' || role === 'LEADER' && myStream === task.workstream) && <label className="expo-manual-status">Task status<div className="fw fw--auto"><select value={task.status} disabled={busy} onChange={event => act('patch', `/api/expo/tasks/${task.id}/status`, { status: event.target.value, manual: true })}><option value="TODO">To do</option><option value="IN_PROGRESS">In progress</option><option value="REVIEW">Pending approval</option><option value="DONE">Done</option><option value="CANCELLED">Cancelled</option></select></div></label>}
    {mine && task.status === 'TODO' && task.acceptanceStatus === 'ACCEPTED' && <button disabled={busy} onClick={()=>act('patch',`/api/expo/tasks/${task.id}/status`,{status:'IN_PROGRESS'})}>Start task</button>}
    {mine && task.status === 'IN_PROGRESS' && <div className="expo-submission"><label>Evidence link for approval<div className="fw"><input type="url" value={submissionUrl} onChange={e=>setSubmissionUrl(e.target.value)} placeholder="https://"/></div></label><label>Or attach a file or image<input type="file" accept="image/jpeg,image/png,image/webp,.txt,.docx,.doc,.xls,.pdf" onChange={e=>setSubmissionFile(e.target.files?.[0] ?? null)}/><small>JPG, PNG, WebP, TXT, DOCX, DOC, XLS or PDF · Up to 10 MB</small></label><button disabled={busy||(!submissionFile&&!/^https?:\/\//i.test(submissionUrl))} onClick={submitForReview}>{busy ? 'Submitting…' : 'Submit for approval'}</button></div>}
    {task.submissionUrl && <p><b>Submitted evidence:</b> <a href={task.submissionUrl} target="_blank" rel="noopener noreferrer">Open link <ArrowUpRight size={13}/></a></p>}
    {task.reviewFeedback && <div className="expo-issue"><b>Changes requested:</b> {task.reviewFeedback}</div>}
    {lead && task.status === 'REVIEW' && <div className="expo-review-actions"><button disabled={busy} onClick={()=>act('patch',`/api/expo/tasks/${task.id}/status`,{status:'DONE'})}>Approve task</button><label>Changes needed<div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}><input value={reviewReason} onChange={e=>setReviewReason(e.target.value)} placeholder="Explain what should change"/></div></label><button disabled={busy||reviewReason.trim().length<10} onClick={()=>act('patch',`/api/expo/tasks/${task.id}/status`,{status:'IN_PROGRESS',reason:reviewReason})}>Request changes</button></div>}
    {mine && task.acceptanceStatus !== 'ACCEPTED' && <div className="expo-inline-actions"><button disabled={busy} onClick={()=>act('post',`/api/expo/tasks/${task.id}/acceptance`,{decision:'ACCEPTED'})}>Accept task</button><div className="fw" style={{ '--dl': '-4s' } as React.CSSProperties}><input value={reason} onChange={e=>setReason(e.target.value)} placeholder="Request a change to scope or deadline"/></div><button disabled={busy||reason.trim().length<15} onClick={()=>act('post',`/api/expo/tasks/${task.id}/acceptance`,{decision:'CHANGE_REQUESTED',reason})}>Request change</button></div>}
    {task.changeRequest && <div className="expo-issue"><b>Change requested:</b> {task.changeRequest}{lead && <div className="expo-inline-actions"><GDatePicker label="Revised deadline" value={dueDate} onChange={setDueDate}/><GTimePicker label="Revised time" value={dueTime} onChange={setDueTime}/><div className="fw" style={{ '--dl': '-6s' } as React.CSSProperties}><input value={description} onChange={e=>setDescription(e.target.value)} placeholder="Updated task brief"/></div><button disabled={busy} onClick={()=>act('patch',`/api/expo/tasks/${task.id}/acceptance`,{dueDate:dueDate?new Date(`${dueDate}T${dueTime||'17:00'}`).toISOString():null,description})}>Apply update</button></div>}</div>}
    {task.blockerRaisedAt && !task.blockerResolvedAt ? <div className="expo-issue"><b>Blocked:</b> {task.blockerReason} {(mine||lead) && <button disabled={busy} onClick={()=>act('patch',`/api/expo/tasks/${task.id}/blocker`,{})}>Resolve blocker</button>}</div> : mine && <div className="expo-inline-actions"><div className="fw"><input value={reason} onChange={e=>setReason(e.target.value)} placeholder="What is blocking the task?"/></div><button disabled={busy||reason.trim().length<15} onClick={()=>act('post',`/api/expo/tasks/${task.id}/blocker`,{reason})}>Raise blocker</button></div>}
    <div className="expo-task-comment"><label>Comment on this task<div className="fw"><textarea value={comment} onChange={event=>setComment(event.target.value)} placeholder="Share an update, question, or feedback" maxLength={2000}/></div></label><button type="button" disabled={busy || !comment.trim()} onClick={postComment}>Post comment</button></div>
    <TaskActivity events={task.events ?? []} userId={userId} memberMap={memberMap}/>
    {error && <p role="alert" className="expo-inline-error">{error}</p>}
  </div>}</div>;
}

const eventLabels: Record<string, string> = { ASSIGNED: 'Assigned', ACCEPTED: 'Accepted', CHANGE_REQUESTED: 'Assignment change requested', ASSIGNMENT_UPDATED: 'Assignment updated', STARTED: 'Started', SUBMITTED: 'Submitted for approval', APPROVED: 'Approved', CHANGES_REQUESTED: 'Changes requested', BLOCKED: 'Blocker raised', BLOCKER_RESOLVED: 'Blocker resolved', COMMENT: 'Comment', STATUS_UPDATED: 'Status updated', AUTO_CANCELLED: 'Cancelled automatically', CANCELLED: 'Cancelled' };

function TaskActivity({ events, userId, memberMap }: { events: TaskEvent[]; userId: string; memberMap?: Map<string, { user?: { name?: string } | null }> }) {
  const detailFor = (event: TaskEvent) => {
    if (!event.detail) return null;
    const match = /^Assigned to (.+)$/.exec(event.detail);
    const memberName = match ? memberMap?.get(match[1])?.user?.name : null;
    return memberName ? `Assigned to ${memberName}` : event.detail;
  };
  return <div className="expo-task-activity"><strong>Activity history</strong>{events.length ? <ol>{events.map(event => { const detail = detailFor(event); return <li key={event.id}><b>{eventLabels[event.action] || event.action.replaceAll('_', ' ').toLowerCase()}</b> · {event.actorId === userId ? 'You' : 'Team'} · <time dateTime={event.createdAt}>{new Date(event.createdAt).toLocaleString()}</time>{detail && <div>{/^https?:\/\//i.test(detail) ? <a href={detail} target="_blank" rel="noopener noreferrer">Evidence link <ArrowUpRight size={13}/></a> : detail}</div>}</li>; })}</ol> : <p>No activity recorded yet.</p>}</div>;
}

export function PendingApprovalsQueue({ tasks, memberMap, userId, role, myStream }: { tasks: TaskActionTask[]; memberMap: Map<string, { user?: { name?: string } | null }>; userId: string; role: string; myStream: string | null }) {
  if (role === 'MEMBER') return null;
  const pending = tasks.filter(task => task.status === 'REVIEW' && task.assigneeId !== userId && (role === 'MANAGER' || role === 'ASSISTANT_MANAGER' || role === 'LEADER' && task.workstream === myStream));
  return <section className="expo-approvals-queue" aria-label="Pending task approvals"><div className="expo-section-heading"><div><span>REVIEW DESK</span><h2>Pending approvals <small>({pending.length})</small></h2></div></div>{pending.length ? <div className="expo-record-list">{pending.map(task => <article key={task.id}><div className="expo-record-meta">{task.workstream} / {memberMap.get(task.assigneeId)?.user?.name || 'Team member'}</div><h3>{task.title}</h3><p>{task.dueDate ? `Due ${new Date(task.dueDate).toLocaleString()}` : 'No deadline set'}</p>{task.submissionUrl && <a href={task.submissionUrl} target="_blank" rel="noopener noreferrer">Review evidence <ArrowUpRight size={13}/></a>}<TaskActions task={task} userId={userId} role={role} myStream={myStream}/></article>)}</div> : <div className="expo-empty">No tasks are waiting for approval.</div>}</section>;
}

export function DecisionPanel({ decisions, streams, role, myStream, members }: { decisions: Decision[]; streams: string[]; role: string; myStream: string | null; members: Member[] }) {
  const client = useQueryClient();
  const [open,setOpen] = useState(false); const [error,setError] = useState(''); const [busy,setBusy] = useState(false);
  const canWrite = role !== 'MEMBER';
  const names = new Map(members.map(m=>[m.userId,m.user?.name||'Member']));
  const submit = async(e:React.FormEvent<HTMLFormElement>)=>{e.preventDefault();setBusy(true);setError('');try{await expoApiClient.post('/api/expo/decisions',Object.fromEntries(new FormData(e.currentTarget)));await client.invalidateQueries({queryKey:['malakand-expo']});setOpen(false)}catch(err){setError(message(err))}finally{setBusy(false)}};
  return <><div className="expo-section-heading"><div><span>APPROVAL TRAIL</span><h2>Decision log</h2></div>{canWrite&&<button className="expo-action" onClick={()=>setOpen(true)}><Plus size={16}/> Record decision</button>}</div><p className="expo-note">Keep important calls, approvals, and source links in one place.</p><div className="expo-record-list">{decisions.map(d=><article key={d.id}><div className="expo-record-meta">{d.workstream||'Event wide'} / {new Date(d.createdAt).toLocaleDateString()} / {names.get(d.decidedById)||'Manager'}</div><h3>{d.title}</h3><p>{d.detail}</p>{d.evidenceUrl&&<a href={d.evidenceUrl} target="_blank" rel="noopener noreferrer">Supporting link <ArrowUpRight size={13}/></a>}</article>)}{!decisions.length&&<div className="expo-empty">No decisions recorded yet.</div>}</div>{open&&<div className="expo-modal-backdrop"><div className="expo-modal"><button className="expo-close" onClick={()=>setOpen(false)}><X size={18}/></button><span className="expo-modal-kicker">DECISION REGISTER</span><h2>Record a decision</h2><form onSubmit={submit}><label>Title<div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}><input name="title" required/></div></label><label>What was decided?<div className="fw"><textarea name="detail" required minLength={10}/></div></label><label>Workstream<div className="fw"><select name="workstream"><option value="">Event wide</option>{(role==='LEADER'?streams.filter(s=>s===myStream):streams).map(s=><option key={s}>{s}</option>)}</select></div></label><label>Supporting link<div className="fw" style={{ '--dl': '-4s' } as React.CSSProperties}><input name="evidenceUrl" type="url" placeholder="https://"/></div></label>{error&&<p className="expo-inline-error">{error}</p>}<button className="expo-submit" disabled={busy}>Save decision</button></form></div></div>}</>;
}

export function CoveragePanel({ needs, members, streams, role }: { needs: ShiftNeed[]; members: Member[]; streams: string[]; role: string }) {
  const client=useQueryClient(); const [error,setError]=useState(''); const [busy,setBusy]=useState(false);
  const submit=async(e:React.FormEvent<HTMLFormElement>)=>{e.preventDefault();setBusy(true);setError('');try{const body=Object.fromEntries(new FormData(e.currentTarget));await expoApiClient.post('/api/expo/shift-needs',{...body,minimumPeople:Number(body.minimumPeople)});await client.invalidateQueries({queryKey:['malakand-expo']});e.currentTarget.reset()}catch(err){setError(message(err))}finally{setBusy(false)}};
  const remove=async(id:string)=>{setBusy(true);try{await expoApiClient.delete(`/api/expo/shift-needs/${id}`);await client.invalidateQueries({queryKey:['malakand-expo']})}catch(err){setError(message(err))}finally{setBusy(false)}};
  return <><div className="expo-section-heading"><div><span>EVENT STAFFING</span><h2>Shift coverage</h2></div></div><p className="expo-note">Coverage compares each person's signed working hours with the staffing requirement. It is a planning view, not an attendance record.</p>{role==='MANAGER'||role==='ASSISTANT_MANAGER'?<form className="expo-coverage-form" onSubmit={submit}><label>Workstream<div className="fw"><select name="workstream">{streams.map(s=><option key={s}>{s}</option>)}</select></div></label><label>Day<div className="fw"><select name="day">{days.map(d=><option key={d}>{d}</option>)}</select></div></label><label>From<div className="fw" style={{ '--dl': '-6s' } as React.CSSProperties}><input name="startTime" type="time" required/></div></label><label>Until<div className="fw"><input name="endTime" type="time" required/></div></label><label>People needed<div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}><input name="minimumPeople" type="number" min="1" max="100" defaultValue="1" required/></div></label><button className="expo-action" disabled={busy}>Add requirement</button></form>:null}{error&&<p className="expo-inline-error">{error}</p>}<div className="expo-record-list">{needs.map(n=>{const available=members.filter(m=>m.workstream===n.workstream&&m.workingDays?.includes(n.day)&&m.workStart&&m.workEnd&&m.workStart<=n.startTime&&m.workEnd>=n.endTime);const gap=Math.max(0,n.minimumPeople-available.length);return <article className="expo-coverage-row" key={n.id}><div><div className="expo-record-meta">{n.workstream} / {n.day} / {n.startTime}–{n.endTime}</div><h3>{gap?`${gap} person${gap===1?'':'s'} short`:'Covered'}</h3><p>{available.length} available of {n.minimumPeople} needed · {available.map(m=>m.user?.name).join(', ')||'No matching schedules'}</p></div>{(role==='MANAGER'||role==='ASSISTANT_MANAGER')&&<button onClick={()=>remove(n.id)} aria-label="Remove requirement"><X size={17}/></button>}</article>})}{!needs.length&&<div className="expo-empty">Add the first staffing requirement to see coverage gaps.</div>}</div></>;
}

export function BudgetPanel({ budgets, expenses, streams, role }: { budgets: Budget[]; expenses: Expense[]; streams: string[]; role: string }) {
  const client=useQueryClient(); const [editing,setEditing]=useState<string|null>(null);const [amount,setAmount]=useState('');const [error,setError]=useState('');const [busy,setBusy]=useState(false);
  const save=async(stream:string)=>{setBusy(true);setError('');try{await expoApiClient.put(`/api/expo/budgets/${encodeURIComponent(stream)}`,{amount:Number(amount)});await client.invalidateQueries({queryKey:['malakand-expo']});setEditing(null)}catch(e){setError(message(e))}finally{setBusy(false)}};
  const money=(n:number)=>`PKR ${n.toLocaleString('en-PK')}`;
  return <><div className="expo-section-heading"><div><span>FINANCIAL PLAN</span><h2>Workstream budgets</h2></div></div><p className="expo-note">Pending requests are shown separately from approved spending so managers can see the full commitment.</p>{error&&<p className="expo-inline-error">{error}</p>}<div className="expo-record-list">{streams.map(stream=>{const budget=budgets.find(b=>b.workstream===stream);const limit=budget?.amount??0;const approved=expenses.filter(e=>e.category===stream&&e.status==='APPROVED').reduce((s,e)=>s+e.amount,0);const pending=expenses.filter(e=>e.category===stream&&e.status==='PENDING').reduce((s,e)=>s+e.amount,0);return <article className="expo-budget-row" key={stream}><div><div className="expo-record-meta">{stream}</div><h3>{budget?money(limit):'Budget not set'}</h3><p>{budget?`Approved ${money(approved)} · Pending ${money(pending)} · Available after pending ${money(limit-approved-pending)}`:`Approved ${money(approved)} · Pending ${money(pending)} · Set a budget to calculate availability`}</p></div>{role==='MANAGER'&&<div>{editing===stream?<div className="expo-inline-actions"><div className="fw" style={{ '--dl': '-4s' } as React.CSSProperties}><input type="number" min="0" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></div><button disabled={busy} onClick={()=>save(stream)}>Save</button></div>:<button className="expo-inline-link" onClick={()=>{setEditing(stream);setAmount(String(limit))}}>Set budget</button>}</div>}</article>})}</div></>;
}
