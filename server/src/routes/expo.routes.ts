import { Router, Response } from 'express';
import { ExpoRole, ExpoTaskStatus, TaskStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { AuthRequest, verifyToken } from '../middleware/auth';
import { resend } from '../lib/mailer';
import { buildExpoEmailHtml } from '../lib/expoEmailTemplate';
import { createNotification } from '../lib/notifications';
import multer from 'multer';
import path from 'path';
import { imagekit } from '../lib/imagekit';

const router = Router();
router.use(verifyToken);
const roles: ExpoRole[] = ['MANAGER', 'ASSISTANT_MANAGER', 'LEADER', 'MEMBER'];
const getStreams = async () => [...(await prisma.department.findMany({ select: { name: true }, orderBy: { name: 'asc' } })).map(d => d.name), 'Finance'];
const clean = (v: unknown, max = 200) => typeof v === 'string' ? v.trim().slice(0, max) : '';
const url = (v: unknown) => { const value = clean(v, 2000); if (!value) return null; try { const parsed = new URL(value); return ['http:', 'https:'].includes(parsed.protocol) ? parsed.toString() : null; } catch { return null; } };
const fail = (res: Response, message: string, status = 400) => res.status(status).json({ message });
const AGREEMENT_VERSION = '2026-11-01';
const AGREEMENT_TEXT = `Malakand Expo participation agreement (${AGREEMENT_VERSION}). Saturday and Sunday are required availability days for the remote project team. On other days, I may set flexible working hours and will keep them current in Slack so project notifications are not missed. A project meeting may be scheduled on Saturday or Sunday at a reasonable time; I will attend, use the meeting link shared in the project workspace and Slack, and contribute practical suggestions that improve delivery, performance, or workflow. I will communicate availability changes promptly and complete or raise blockers on assigned work before its deadline. Three overdue assigned tasks may end my participation in this project. Planned leave must be requested at least 24 hours before it begins. To withdraw, I will submit a clear reason and supporting link for management review. My drawn signature records my acknowledgment of these expectations and schedule.`;

const portalStatusForExpo = (status: ExpoTaskStatus): TaskStatus => ({
  TODO: TaskStatus.TODO,
  IN_PROGRESS: TaskStatus.IN_PROGRESS,
  REVIEW: TaskStatus.PENDING_APPROVAL,
  DONE: TaskStatus.DONE,
  CANCELLED: TaskStatus.CANCELLED,
})[status];
const portalPriorityForExpo = (priority: string) => ({ LOW: 1, NORMAL: 2, MEDIUM: 2, HIGH: 3, URGENT: 4 }[priority] ?? 2);

async function syncPortalTaskState(task: { id: string; status: ExpoTaskStatus; dueDate: Date | null; description: string | null; reviewedAt?: Date | null }) {
  const status = portalStatusForExpo(task.status);
  await prisma.task.updateMany({
    where: { expoLegacyTaskId: task.id },
    data: {
      status,
      dueDate: task.dueDate,
      description: task.description,
      ...(status === TaskStatus.PENDING_APPROVAL ? { submittedAt: new Date() } : {}),
      ...(status === TaskStatus.CANCELLED ? { cancelledAt: task.reviewedAt ?? new Date(), cancelReason: 'Cancelled in the Malakand Expo workspace.' } : {}),
    },
  });
}

async function access(req: AuthRequest) {
  // Membership is assigned explicitly by a manager. Avoid a write on every
  // Expo request: it delayed initial loads and kept the database connection
  // busy even when the user was only opening the sidebar.
  const membership = await prisma.expoMember.findUnique({
    where: { userId: req.userId! },
    select: { role: true, workstream: true, agreedAt: true, removedAt: true },
  });
  return { role: membership && !membership.removedAt ? membership.role : null, workstream: membership?.workstream ?? null, agreedAt: membership?.agreedAt ?? null };
}
const canManage = (role: ExpoRole | null) => role === 'MANAGER' || role === 'ASSISTANT_MANAGER';
const audit = (entry: { actorId: string; action: string; entityType: string; entityId?: string | null; workstream?: string | null; detail?: string | null }) =>
  prisma.expoAuditLog.create({ data: entry }).catch(error => console.error('[expo/audit]', error));
const expoFileTypes = new Set(['.txt', '.docx', '.doc', '.xls', '.pdf']);
const expoFileUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 }, fileFilter: (_req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!expoFileTypes.has(ext)) return cb(new Error('Only .txt, .docx, .doc, .xls and .pdf files are allowed.'));
  cb(null, true);
} });
router.post('/reference-upload', async (req: AuthRequest, res, next) => {
  try { if (await signedAccess(req, res)) next(); }
  catch (error) { console.error('[expo/reference access]', error); fail(res, 'Could not verify Expo access.', 500); }
}, (req: AuthRequest, res, next) => {
  expoFileUpload.single('file')(req, res, error => {
    if (error) return void fail(res, error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE' ? 'File must be 20 MB or smaller.' : error.message || 'Upload rejected.');
    next();
  });
}, async (req: AuthRequest, res) => {
  try {
    const file = req.file;
    if (!file) return void fail(res, 'Choose a file to upload.');
    const ext = path.extname(file.originalname).toLowerCase();
    const bytes = file.buffer;
    const isPdf = bytes.subarray(0, 5).toString() === '%PDF-';
    const isZip = bytes.subarray(0, 2).toString() === 'PK';
    const isOle = bytes.subarray(0, 8).equals(Buffer.from([0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]));
    let validText = false;
    if (ext === '.txt' && !bytes.includes(0)) {
      try { new TextDecoder('utf-8', { fatal: true }).decode(bytes); validText = true; } catch { /* invalid text */ }
    }
    if (!((ext === '.pdf' && isPdf) || (ext === '.docx' && isZip) || (['.doc','.xls'].includes(ext) && isOle) || validText)) return void fail(res, 'The file content does not match its extension.');
    const result = await imagekit.upload({ file: bytes, fileName: path.basename(file.originalname), folder: '/gfix-portal/expo/references' });
    res.json({ url: result.url, name: result.name, size: result.size, fileId: result.fileId });
  } catch (error) { console.error('[expo/reference upload]', error); fail(res, 'Could not upload file.', 500); }
});

// Task briefs and submissions can include a visual reference as well as the
// document formats allowed for the shared reference library.
const expoTaskAttachmentTypes = new Set([...expoFileTypes, '.jpg', '.jpeg', '.png', '.webp']);
const expoTaskAttachmentUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: (_req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!expoTaskAttachmentTypes.has(ext)) return cb(new Error('Choose a JPG, PNG, WebP, TXT, DOCX, DOC, XLS or PDF file.'));
  cb(null, true);
} });
router.post('/task-attachment-upload', async (req: AuthRequest, res, next) => {
  try { if (await signedAccess(req, res)) next(); }
  catch (error) { console.error('[expo/task attachment access]', error); fail(res, 'Could not verify Expo access.', 500); }
}, (req: AuthRequest, res, next) => {
  expoTaskAttachmentUpload.single('file')(req, res, error => {
    if (error) return void fail(res, error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE' ? 'File must be 10 MB or smaller.' : error.message || 'Upload rejected.');
    next();
  });
}, async (req: AuthRequest, res) => {
  try {
    const file = req.file;
    if (!file) return void fail(res, 'Choose a task attachment.');
    const ext = path.extname(file.originalname).toLowerCase();
    const bytes = file.buffer;
    const isPdf = bytes.subarray(0, 5).toString() === '%PDF-';
    const isZip = bytes.subarray(0, 2).toString() === 'PK';
    const isOle = bytes.subarray(0, 8).equals(Buffer.from([0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]));
    const isJpeg = bytes.subarray(0, 3).equals(Buffer.from([0xff,0xd8,0xff]));
    const isPng = bytes.subarray(0, 8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
    const isWebp = bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP';
    let validText = false;
    if (ext === '.txt' && !bytes.includes(0)) {
      try { new TextDecoder('utf-8', { fatal: true }).decode(bytes); validText = true; } catch { /* invalid text */ }
    }
    const valid = (ext === '.pdf' && isPdf) || (ext === '.docx' && isZip) || (['.doc', '.xls'].includes(ext) && isOle) || validText || (['.jpg', '.jpeg'].includes(ext) && isJpeg) || (ext === '.png' && isPng) || (ext === '.webp' && isWebp);
    if (!valid) return void fail(res, 'The attachment content does not match its file type.');
    const result = await imagekit.upload({ file: bytes, fileName: path.basename(file.originalname), folder: '/gfix-portal/expo/task-attachments' });
    res.json({ url: result.url, name: result.name, size: result.size, fileId: result.fileId });
  } catch (error) { console.error('[expo/task attachment upload]', error); fail(res, 'Could not upload task attachment.', 500); }
});
router.get('/access', async (req: AuthRequest, res) => {
  try {
    // The sidebar uses this on every device to decide whether to show the
    // private event link. Never allow a browser, PWA, or proxy to reuse a
    // stale membership response after a manager has added someone.
    res.set('Cache-Control', 'no-store, max-age=0, must-revalidate');
    const me = await access(req);
    res.json({ isMember: !!me.role, isManager: canManage(me.role) });
  }
  catch { fail(res, 'Could not check Expo access.', 500); }
});
async function signedAccess(req: AuthRequest, res: Response) {
  const me = await access(req);
  if (!me.role) { fail(res, 'You are not part of Malakand Expo.', 403); return null; }
  if (!me.agreedAt) { fail(res, 'Sign the project agreement before using this workspace.', 403); return null; }
  return me;
}

router.post('/agreement', async (req: AuthRequest, res) => {
  try {
    const me = await access(req);
    if (!me.role) return void fail(res, 'Expo access required.', 403);
    if (me.agreedAt) return void fail(res, 'Agreement is already signed.');
    const days = req.body.workingDays;
    // Accept the explicit fields and the schedule object sent by the
    // agreement form. This keeps the agreement flow reliable while a client
    // refreshes between portal releases.
    const hours = req.body.workingHours;
    const start = clean(req.body.workStart ?? hours?.start), end = clean(req.body.workEnd ?? hours?.end), timeZone = clean(req.body.timeZone, 80);
    const signature = req.body.signatureData;
    if (!Array.isArray(days) || !days.includes('Sat') || !days.includes('Sun') || days.some(d => !['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].includes(d))) return void fail(res, 'Saturday and Sunday are required project availability days.');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(end) || end <= start) return void fail(res, 'Choose valid start and end times.');
    if (!timeZone || typeof signature !== 'string' || signature.length > 150000 || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(signature)) return void fail(res, 'Draw your signature and set a time zone.');
    res.json(await prisma.expoMember.update({ where: { userId: req.userId! }, data: { workingDays: days, workStart: start, workEnd: end, timeZone, signatureData: signature, agreedAt: new Date(), agreementVersion: AGREEMENT_VERSION, agreementText: AGREEMENT_TEXT } }));
  } catch (error) { console.error('[expo/agreement]', error); fail(res, 'Could not save agreement.', 500); }
});

router.post('/requests', async (req: AuthRequest, res) => {
  try {
    if (!await signedAccess(req, res)) return;
    const kind = clean(req.body.kind), reason = clean(req.body.reason, 3000), proofUrl = url(req.body.proofUrl);
    if (!['LEAVE','WITHDRAWAL'].includes(kind) || reason.length < 30) return void fail(res, 'Give a clear reason of at least 30 characters.');
    if (req.body.proofUrl && !proofUrl) return void fail(res, 'Use a valid supporting link.');
    if (kind === 'WITHDRAWAL' && !proofUrl) return void fail(res, 'A supporting link is required for withdrawal.');
    let startAt: Date | null = null, endAt: Date | null = null;
    if (kind === 'LEAVE') {
      startAt = new Date(req.body.startAt); endAt = new Date(req.body.endAt);
      if (isNaN(startAt.getTime()) || isNaN(endAt.getTime()) || startAt.getTime() < Date.now() + 24 * 3600000 || endAt <= startAt) return void fail(res, 'Planned leave must be submitted at least 24 hours before it starts, with a valid end time.');
    }
    const request = await prisma.expoRequest.create({ data: { userId: req.userId!, kind, reason, proofUrl, startAt, endAt } });
    await audit({ actorId: req.userId!, action: 'REQUEST_SUBMITTED', entityType: 'REQUEST', entityId: request.id, detail: kind });
    res.json(request);
  } catch { fail(res, 'Could not submit request.', 500); }
});
router.patch('/requests/:id', async (req: AuthRequest, res) => {
  try {
    const me = await signedAccess(req, res);
    if (!me) return;
    if (me.role !== 'MANAGER') return void fail(res, 'Manager review required.', 403);
    if (!['APPROVED','REJECTED'].includes(req.body.status)) return void fail(res, 'Invalid decision.');
    const request = await prisma.expoRequest.findUnique({ where: { id: String(req.params.id) } });
    if (!request || request.status !== 'PENDING') return void fail(res, 'Pending request not found.', 404);
    const updated = await prisma.expoRequest.update({ where: { id: request.id }, data: { status: req.body.status, reviewedById: req.userId!, reviewedAt: new Date() } });
    if (request.kind === 'WITHDRAWAL' && req.body.status === 'APPROVED') await prisma.expoMember.update({ where: { userId: request.userId }, data: { removedAt: new Date(), removedReason: 'Approved withdrawal' } });
    await audit({ actorId: req.userId!, action: `REQUEST_${req.body.status}`, entityType: 'REQUEST', entityId: request.id, detail: request.kind });
    res.json(updated);
  } catch { fail(res, 'Could not review request.', 500); }
});

router.get('/', async (req: AuthRequest, res) => {
  try {
    const me = await access(req);
    if (!me.role) return void fail(res, 'You are not part of Malakand Expo.', 403);
    if (!me.agreedAt) return void res.json({ me, agreement: { version: AGREEMENT_VERSION, text: AGREEMENT_TEXT } });
    if (!canManage(me.role)) return void fail(res, 'Malakand Expo management access is required. Use My Tasks for assigned Expo work.', 403);
    const [members, users, allTasks, portalTasks, resources, expenses, decisions, budgets, shiftNeeds, streams, archivedMembers, auditLog, meetings] = await Promise.all([
      prisma.expoMember.findMany({ where: { removedAt: null }, orderBy: { joinedAt: 'asc' } }),
      prisma.user.findMany({ where: { isActive: true }, select: { id: true, name: true, email: true, avatarUrl: true } }),
      prisma.expoTask.findMany({ orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }], include: { events: { orderBy: { createdAt: 'asc' } } } }),
      prisma.task.findMany({ where: { isExpoTask: true }, orderBy: [{ dueDate: 'asc' }, { updatedAt: 'desc' }], select: { id: true, title: true, status: true, priority: true, dueDate: true, assignee: { select: { id: true, name: true } }, createdBy: { select: { id: true, name: true } } } }),
      prisma.expoResource.findMany({ orderBy: { createdAt: 'desc' } }),
      me.role === 'MANAGER' ? prisma.expoExpense.findMany({ orderBy: { createdAt: 'desc' } }) : canManage(me.role) || me.role === 'LEADER' ? prisma.expoExpense.findMany({ where: { createdById: req.userId }, orderBy: { createdAt: 'desc' } }) : Promise.resolve([]),
      prisma.expoDecision.findMany({ orderBy: { createdAt: 'desc' } }),
      me.role === 'MANAGER' ? prisma.expoBudget.findMany({ orderBy: { workstream: 'asc' } }) : Promise.resolve([]),
      prisma.expoShiftNeed.findMany({ orderBy: [{ day: 'asc' }, { startTime: 'asc' }] }),
      getStreams(),
      me.role === 'MANAGER' ? prisma.expoMember.findMany({ where: { removedAt: { not: null } }, orderBy: { removedAt: 'desc' } }) : Promise.resolve([]),
      me.role === 'MANAGER' ? prisma.expoAuditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 250 }) : Promise.resolve([]),
      prisma.expoMeeting.findMany({ orderBy: { scheduledAt: 'desc' }, include: { attendances: true } }),
    ]);
    const visibleTasks = allTasks;
    const people = new Map(users.map(u => [u.id, u]));
    const visibleMembers = members;
    const roster = visibleMembers.map(m => ({ ...m, user: people.get(m.userId) ?? null, assigned: visibleTasks.filter(t => t.assigneeId === m.userId).length, completed: visibleTasks.filter(t => t.assigneeId === m.userId && t.status === 'DONE').length }));
    const requests = await prisma.expoRequest.findMany({ orderBy: { createdAt: 'desc' } });
    const suggestions = me.role === 'MANAGER' ? await prisma.expoSuggestion.findMany({ orderBy: { createdAt: 'desc' } }) : await prisma.expoSuggestion.findMany({ where: { userId: req.userId }, orderBy: { createdAt: 'desc' } });
    const tickets = await prisma.expoSupportTicket.findMany({ orderBy: { updatedAt: 'desc' } });
    const visibleStreams = streams;
    const visibleResources = me.role === 'ASSISTANT_MANAGER' ? resources.filter(r => r.category !== 'Finance') : resources;
    const visibleDecisions = decisions;
    const visibleShiftNeeds = shiftNeeds;
    const archivedUsers = archivedMembers.length ? await prisma.user.findMany({ where: { id: { in: archivedMembers.map(member => member.userId) } }, select: { id: true, name: true, email: true, avatarUrl: true } }) : [];
    const archivedPeople = new Map(archivedUsers.map(user => [user.id, user]));
    const auditActors = new Map(users.map(person => [person.id, person]));
    const taskAudit = me.role === 'MANAGER' ? allTasks.flatMap(task => task.events.map(event => ({ id: `task-${event.id}`, actorId: event.actorId, action: event.action, entityType: 'TASK', entityId: task.id, workstream: task.workstream, detail: task.title, createdAt: event.createdAt }))) : [];
    const auditTrail = [...taskAudit, ...auditLog].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 300).map(entry => ({ ...entry, actor: auditActors.get(entry.actorId) ?? null }));
    res.json({ me, agreement: { version: AGREEMENT_VERSION, text: AGREEMENT_TEXT }, streams: visibleStreams, members: roster.map(m => {
      const canSeeSchedule = canManage(me.role) || m.userId === req.userId || me.role === 'LEADER' && m.workstream === me.workstream;
      return {...m, signatureData: canManage(me.role) || m.userId === req.userId ? m.signatureData : null, workingDays: canSeeSchedule ? m.workingDays : null, workStart: canSeeSchedule ? m.workStart : null, workEnd: canSeeSchedule ? m.workEnd : null, timeZone: canSeeSchedule ? m.timeZone : null };
    }), archivedMembers: archivedMembers.map(member => ({ ...member, user: archivedPeople.get(member.userId) ?? null })), tasks: visibleTasks, portalTasks, resources: visibleResources, expenses, requests, decisions: visibleDecisions, budgets, shiftNeeds: visibleShiftNeeds, meetings, suggestions, tickets, users: me.role === 'MANAGER' ? users : [], auditTrail, overall: { total: visibleTasks.length, completed: visibleTasks.filter(t => t.status === 'DONE').length, overdue: visibleTasks.filter(t => t.dueDate && t.dueDate < new Date() && t.status !== 'DONE').length } });
  } catch (error) { console.error('[expo/get]', error); fail(res, 'Could not load the Expo workspace.', 500); }
});

router.post('/members', async (req: AuthRequest, res) => {
  try {
    const me = await signedAccess(req, res);
    if (!me) return;
    if (!canManage(me.role) && me.role !== 'LEADER') return void fail(res, 'Manager, assistant manager or leader access required.', 403);
    const { userId, role, workstream } = req.body;
    const streams = await getStreams();
    if (!roles.includes(role) || !await prisma.user.findFirst({ where: { id: userId, isActive: true } })) return void fail(res, 'Choose an active user and valid role.');
    if (role === 'LEADER' && !streams.includes(workstream)) return void fail(res, 'Leaders need a workstream.');
    const previous = await prisma.expoMember.findUnique({ where: { userId } });
    const member = await prisma.expoMember.upsert({ where: { userId }, create: { userId, role, workstream: streams.includes(workstream) ? workstream : null }, update: { role, workstream: streams.includes(workstream) ? workstream : null, removedAt: null, removedReason: null, overdueCount: 0 } });
    await audit({ actorId: req.userId!, action: previous ? 'MEMBER_UPDATED' : 'MEMBER_ADDED', entityType: 'MEMBER', entityId: member.id, workstream: member.workstream, detail: `${role} · ${userId}` });
    const target = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, name: true } });
    const sender = await prisma.user.findUnique({ where: { id: req.userId }, select: { name: true } });
    const projectRole = role.replaceAll('_',' ').toLowerCase();
    let notificationSent = true;
    if (!previous || previous.removedAt) {
      try {
        await createNotification({ userId, type: 'ANNOUNCEMENT', title: 'You have been added to Malakand Expo', body: `${sender?.name || 'A project manager'} added you as ${projectRole}. Open the project to review and sign your agreement.`, linkPath: '/malakand-expo', entityId: member.id });
      } catch (error) { notificationSent = false; console.error('[expo/member notification]', error); }
    }
    let emailSent = false;
    if (target && (!previous || previous.removedAt) && process.env.RESEND_API_KEY) {
      const from = process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev';
      const link = `${process.env.CLIENT_URL || 'http://localhost:5173'}/malakand-expo`;
      const result = await resend.emails.send({ from, to: target.email, subject: 'You have been added to Malakand Expo', html: buildExpoEmailHtml({ name: target.name, title: 'Welcome to Malakand Expo', message: `${sender?.name || 'A project manager'} added you to the event team. Open the workspace to review and sign your participation agreement before starting work.`, actionUrl: link, detailLabel: 'Your project role', detailValue: projectRole }) });
      emailSent = !result.error;
      if (result.error) console.error('[expo/member email]', result.error);
    }
    res.json({ ...member, emailSent, notificationSent });
  } catch (error) { console.error('[expo/member]', error); fail(res, 'Could not save member.', 500); }
});
router.delete('/members/:userId', async (req: AuthRequest, res) => {
  try {
    const me = await signedAccess(req, res);
    if (!me) return;
    if (me.role !== 'MANAGER') return void fail(res, 'Manager access required.', 403);
    if (req.params.userId === req.userId) return void fail(res, 'You cannot remove yourself.');
    await prisma.expoMember.update({ where: { userId: String(req.params.userId) }, data: { removedAt: new Date(), removedReason: 'Removed by manager' } });
    await audit({ actorId: req.userId!, action: 'MEMBER_REMOVED', entityType: 'MEMBER', entityId: String(req.params.userId), detail: 'Removed from Malakand Expo' });
    res.json({ ok: true });
  } catch { fail(res, 'Could not remove member.', 500); }
});

router.post('/tasks', async (req: AuthRequest, res) => {
  try {
    const me = await signedAccess(req, res);
    if (!me) return;
    if (!me.role || me.role === 'MEMBER') return void fail(res, 'Task assignment is restricted.', 403);
    const title = clean(req.body.title), workstream = clean(req.body.workstream), assigneeId = clean(req.body.assigneeId);
    const streams = await getStreams();
    if (!title || !streams.includes(workstream)) return void fail(res, 'Title and workstream are required.');
    if (me.role === 'LEADER' && workstream !== me.workstream) return void fail(res, 'You can only assign within your workstream.', 403);
    const assignee = await prisma.expoMember.findUnique({ where: { userId: assigneeId } });
    if (!assignee || assignee.removedAt || (assignee.role === 'MEMBER' || assignee.role === 'LEADER') && assignee.workstream !== workstream) return void fail(res, 'Choose an active team member in this workstream.');
    const dueDate = req.body.dueDate ? new Date(req.body.dueDate) : null;
    if (dueDate && isNaN(dueDate.getTime())) return void fail(res, 'Invalid due date.');
    if (req.body.linkUrl && !url(req.body.linkUrl)) return void fail(res, 'Use a valid HTTP or HTTPS link.');
    const assigneeUser = await prisma.user.findUnique({ where: { id: assigneeId }, select: { name: true, departmentId: true } });
    const description = clean(req.body.description, 4000) || null;
    const priority = ['LOW', 'NORMAL', 'HIGH', 'URGENT'].includes(req.body.priority) ? req.body.priority : 'NORMAL';
    const linkUrl = url(req.body.linkUrl);
    const linkLabel = clean(req.body.linkLabel) || null;
    const task = await prisma.$transaction(async tx => {
      const expoTask = await tx.expoTask.create({ data: { title, description, workstream, assigneeId, createdById: req.userId!, priority, dueDate, linkUrl, linkLabel, events: { create: { actorId: req.userId!, action: 'ASSIGNED', detail: `Assigned to ${assigneeUser?.name || 'team member'}` } } } });
      await tx.task.create({
        data: {
          title,
          description,
          status: TaskStatus.TODO,
          priority: portalPriorityForExpo(priority),
          points: 0,
          dueDate,
          isExpoTask: true,
          expoLegacyTaskId: expoTask.id,
          departmentId: assigneeUser?.departmentId ?? null,
          createdById: req.userId!,
          assigneeId,
          attachments: linkUrl ? { create: [{ fileName: linkLabel || 'Expo reference', driveLink: linkUrl, uploadedById: req.userId! }] } : undefined,
        },
      });
      return expoTask;
    });
    await audit({ actorId: req.userId!, action: 'TASK_ASSIGNED', entityType: 'TASK', entityId: task.id, workstream, detail: title });
    let notificationSent = true;
    try {
      await createNotification({ userId: assigneeId, type: 'TASK_ASSIGNED', title: 'New Malakand Expo task', body: `${title} · ${workstream}${dueDate ? ` · Due ${dueDate.toLocaleString('en-PK', { timeZone: 'Asia/Karachi' })}` : ''}`, linkPath: `/malakand-expo?tab=tasks&task=${encodeURIComponent(task.id)}`, entityId: task.id });
    } catch (error) { notificationSent = false; console.error('[expo/task notification]', error); }
    res.json({ ...task, notificationSent });
  } catch (error) { console.error('[expo/task]', error); fail(res, 'Could not create task.', 500); }
});
router.post('/tasks/:id/comments', async (req: AuthRequest, res) => {
  try {
    const me = await signedAccess(req, res);
    if (!me) return;
    const task = await prisma.expoTask.findUnique({ where: { id: String(req.params.id) } });
    if (!task || !me.role) return void fail(res, 'Task not found.', 404);
    const canAccess = task.assigneeId === req.userId || canManage(me.role) || me.role === 'LEADER' && task.workstream === me.workstream;
    if (!canAccess) return void fail(res, 'You cannot comment on this task.', 403);
    const detail = clean(req.body.comment, 2000);
    if (!detail) return void fail(res, 'Write a comment before posting.');
    const event = await prisma.$transaction(async tx => {
      const created = await tx.expoTaskEvent.create({ data: { taskId: task.id, actorId: req.userId!, action: 'COMMENT', detail } });
      const portalTask = await tx.task.findUnique({ where: { expoLegacyTaskId: task.id }, select: { id: true } });
      if (portalTask) await tx.taskComment.create({ data: { taskId: portalTask.id, authorId: req.userId!, body: detail } });
      return created;
    });
    await audit({ actorId: req.userId!, action: 'TASK_COMMENTED', entityType: 'TASK', entityId: task.id, workstream: task.workstream, detail: task.title });
    res.json(event);
  } catch (error) { console.error('[expo/task comment]', error); fail(res, 'Could not post comment.', 500); }
});
router.patch('/tasks/:id/status', async (req: AuthRequest, res) => {
  try {
    const me = await signedAccess(req, res);
    if (!me) return;
    const task = await prisma.expoTask.findUnique({ where: { id: String(req.params.id) } });
    if (!task || !me.role) return void fail(res, 'Task not found.', 404);
    const status = req.body.status as ExpoTaskStatus;
    if (!['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE', 'CANCELLED'].includes(status)) return void fail(res, 'Invalid status.');
    const assignee = task.assigneeId === req.userId;
    const reviewer = task.assigneeId !== req.userId && (canManage(me.role) || me.role === 'LEADER' && task.workstream === me.workstream);
    const data: { status: ExpoTaskStatus; submissionUrl?: string | null; reviewFeedback?: string | null; reviewedAt?: Date | null } = { status };
    const manualController = me.role === 'MANAGER' || me.role === 'LEADER' && task.workstream === me.workstream;
    if (req.body.manual === true) {
      if (!manualController) return void fail(res, 'Only a manager or the workstream leader can manually change task status.', 403);
      const updated = await prisma.expoTask.update({ where: { id: task.id }, data: { status, events: { create: { actorId: req.userId!, action: 'STATUS_UPDATED', detail: `Status changed to ${String(status).replace(/_/g, ' ').toLowerCase()}` } } } });
      await syncPortalTaskState(updated);
      await audit({ actorId: req.userId!, action: 'TASK_STATUS_UPDATED', entityType: 'TASK', entityId: task.id, workstream: task.workstream, detail: task.title });
      return void res.json(updated);
    }
    if (status === 'IN_PROGRESS' && task.status === 'TODO') {
      if (!assignee || task.acceptanceStatus !== 'ACCEPTED') return void fail(res, 'Accept your assignment before starting work.', 403);
    } else if (status === 'REVIEW' && task.status === 'IN_PROGRESS') {
      if (!assignee) return void fail(res, 'Only the assignee can submit this task.', 403);
      const evidence = url(req.body.submissionUrl);
      if (!evidence) return void fail(res, 'Paste an HTTP or HTTPS evidence link before submitting.');
      data.submissionUrl = evidence;
      data.reviewFeedback = null;
      data.reviewedAt = null;
    } else if (task.status === 'REVIEW' && (status === 'DONE' || status === 'IN_PROGRESS')) {
      if (!reviewer) return void fail(res, 'A leader or manager must review this task.', 403);
      if (status === 'IN_PROGRESS') {
        const reason = clean(req.body.reason, 2000);
        if (reason.length < 10) return void fail(res, 'Explain the required changes in at least 10 characters.');
        data.reviewFeedback = reason;
      } else data.reviewFeedback = null;
      data.reviewedAt = new Date();
    } else return void fail(res, 'This task cannot move to that status.');
    const action = status === 'REVIEW' ? 'SUBMITTED' : task.status === 'REVIEW' ? status === 'DONE' ? 'APPROVED' : 'CHANGES_REQUESTED' : 'STARTED';
    const detail = action === 'SUBMITTED' ? data.submissionUrl : action === 'CHANGES_REQUESTED' ? data.reviewFeedback : null;
    const updated = await prisma.expoTask.update({ where: { id: task.id }, data: { ...data, events: { create: { actorId: req.userId!, action, detail } } } });
    await syncPortalTaskState(updated);
    await audit({ actorId: req.userId!, action: `TASK_${action}`, entityType: 'TASK', entityId: task.id, workstream: task.workstream, detail: task.title });
    if (status === 'REVIEW') {
      const reviewers = await prisma.expoMember.findMany({ where: { removedAt: null, OR: [{ role: { in: ['MANAGER','ASSISTANT_MANAGER'] } }, { role: 'LEADER', workstream: task.workstream }] }, select: { userId: true } });
      const results = await Promise.allSettled(reviewers.filter(m => m.userId !== req.userId).map(m => notifyTaskUser(m.userId, task.id, 'REVIEW', 'Expo task submitted for approval', `“${task.title}” is ready for your review.`)));
      results.forEach(result => { if (result.status === 'rejected') console.error('[expo/submission notification]', result.reason); });
    } else if (task.status === 'REVIEW') {
      await notifyTaskUser(task.assigneeId, task.id, 'REVIEW', status === 'DONE' ? 'Your Expo task was approved' : 'Changes requested on your Expo task', status === 'DONE' ? `“${task.title}” was approved.` : `“${task.title}” needs changes: ${data.reviewFeedback}`).catch(error => console.error('[expo/review notification]', error));
    }
    res.json(updated);
  } catch (error) { console.error('[expo/task status]', error); fail(res, 'Could not update task.', 500); }
});
router.post('/resources', async (req: AuthRequest, res) => {
  try {
    const me = await signedAccess(req, res);
    if (!me) return;
    if (!canManage(me.role)) return void fail(res, 'Management access required.', 403);
    const title = clean(req.body.title), link = url(req.body.url), category = clean(req.body.category);
    const streams = await getStreams();
    if (!title || !link || !['General', ...streams].includes(category)) return void fail(res, 'Choose a valid category and link.');
    if (category === 'Finance' && me.role !== 'MANAGER') return void fail(res, 'Manager access required for finance links.', 403);
    const resource = await prisma.expoResource.create({ data: { title, url: link, category, createdById: req.userId! } });
    await audit({ actorId: req.userId!, action: 'RESOURCE_ADDED', entityType: 'RESOURCE', entityId: resource.id, workstream: category === 'General' ? null : category, detail: title });
    res.json(resource);
  } catch { fail(res, 'Could not add link.', 500); }
});
router.post('/expenses', async (req: AuthRequest, res) => {
  try {
    const me = await signedAccess(req, res);
    if (!me) return;
    if (me.role !== 'MANAGER') return void fail(res, 'Manager access required.', 403);
    const title = clean(req.body.title), category = clean(req.body.category), amount = Number(req.body.amount);
    if (!title || !(await getStreams()).includes(category) || !Number.isFinite(amount) || amount <= 0) return void fail(res, 'Enter a title, department category and positive amount.');
    if (req.body.linkUrl && !url(req.body.linkUrl)) return void fail(res, 'Use a valid link.');
    const expense = await prisma.expoExpense.create({ data: { title, category, amount, linkUrl: url(req.body.linkUrl), createdById: req.userId! } });
    await audit({ actorId: req.userId!, action: 'EXPENSE_RECORDED', entityType: 'EXPENSE', entityId: expense.id, workstream: category, detail: `${title} · ${amount}` });
    res.json(expense);
  } catch { fail(res, 'Could not add expense.', 500); }
});
router.patch('/expenses/:id', async (req: AuthRequest, res) => {
  try {
    const me = await signedAccess(req, res);
    if (!me) return;
    if (me.role !== 'MANAGER') return void fail(res, 'Manager access required.', 403);
    if (!['APPROVED', 'REJECTED'].includes(req.body.status)) return void fail(res, 'Invalid decision.');
    const expense = await prisma.expoExpense.findUnique({ where: { id: String(req.params.id) } });
    if (!expense || expense.status !== 'PENDING') return void fail(res, 'Pending expense not found.', 404);
    if (req.body.status === 'APPROVED') {
      const budget = await prisma.expoBudget.findUnique({ where: { workstream: expense.category } });
      if (budget) {
        const approved = await prisma.expoExpense.aggregate({ where: { category: expense.category, status: 'APPROVED' }, _sum: { amount: true } });
        if ((approved._sum.amount ?? 0) + expense.amount > budget.amount) return void fail(res, 'This approval exceeds the workstream budget. Raise the budget first.');
      }
    }
    const updated = await prisma.expoExpense.update({ where: { id: String(req.params.id) }, data: { status: req.body.status, reviewReason: clean(req.body.reviewReason, 2000) || null } });
    await audit({ actorId: req.userId!, action: `EXPENSE_${req.body.status}`, entityType: 'EXPENSE', entityId: updated.id, workstream: updated.category, detail: updated.title });
    res.json(updated);
  } catch { fail(res, 'Could not update expense.', 500); }
});

async function notifyTaskUser(userId: string, taskId: string, type: 'TASK_ASSIGNED' | 'REVIEW', title: string, body: string) {
  return createNotification({ userId, type, title, body, linkPath: `/malakand-expo?tab=tasks&task=${encodeURIComponent(taskId)}`, entityId: taskId });
}

router.post('/tasks/:id/acceptance', async (req: AuthRequest, res) => {
  try {
    const me = await signedAccess(req, res); if (!me) return;
    const task = await prisma.expoTask.findUnique({ where: { id: String(req.params.id) } });
    if (!task || task.assigneeId !== req.userId) return void fail(res, 'Only the assignee may respond to this task.', 403);
    if (task.acceptanceStatus === 'ACCEPTED') return void fail(res, 'Task has already been accepted.');
    const decision = clean(req.body.decision), reason = clean(req.body.reason, 2000);
    if (!['ACCEPTED','CHANGE_REQUESTED'].includes(decision)) return void fail(res, 'Choose accept or request a change.');
    if (decision === 'CHANGE_REQUESTED' && reason.length < 15) return void fail(res, 'Explain the requested change in at least 15 characters.');
    const updated = await prisma.expoTask.update({ where: { id: task.id }, data: { acceptanceStatus: decision, acceptedAt: decision === 'ACCEPTED' ? new Date() : null, changeRequest: decision === 'CHANGE_REQUESTED' ? reason : null, changeRequestedAt: decision === 'CHANGE_REQUESTED' ? new Date() : null, events: { create: { actorId: req.userId!, action: decision, detail: decision === 'CHANGE_REQUESTED' ? reason : null } } } });
    await audit({ actorId: req.userId!, action: `TASK_${decision}`, entityType: 'TASK', entityId: task.id, workstream: task.workstream, detail: task.title });
    if (decision === 'CHANGE_REQUESTED') await notifyTaskUser(task.createdById, task.id, 'REVIEW', 'Expo task change requested', `A change was requested for “${task.title}”: ${reason}`).catch(error => console.error('[expo/change request notification]', error));
    res.json(updated);
  } catch (error) { console.error('[expo/acceptance]', error); fail(res, 'Could not save response.', 500); }
});
router.patch('/tasks/:id/acceptance', async (req: AuthRequest, res) => {
  try {
    const me = await signedAccess(req, res); if (!me) return;
    const task = await prisma.expoTask.findUnique({ where: { id: String(req.params.id) } });
    if (!task || !canManage(me.role) && !(me.role === 'LEADER' && task.workstream === me.workstream)) return void fail(res, 'Task access denied.', 403);
    if (task.acceptanceStatus !== 'CHANGE_REQUESTED') return void fail(res, 'No change request is pending.');
    const dueDate = req.body.dueDate ? new Date(req.body.dueDate) : task.dueDate;
    if (dueDate && isNaN(dueDate.getTime())) return void fail(res, 'Invalid deadline.');
    const description = req.body.description === undefined ? task.description : clean(req.body.description, 4000);
    const updated = await prisma.expoTask.update({ where: { id: task.id }, data: { dueDate, description, acceptanceStatus: 'PENDING', changeRequest: null, changeRequestedAt: null, reminder48SentAt: null, reminder24SentAt: null, events: { create: { actorId: req.userId!, action: 'ASSIGNMENT_UPDATED', detail: 'Assignment revised after change request' } } } });
    await syncPortalTaskState(updated);
    await audit({ actorId: req.userId!, action: 'TASK_ASSIGNMENT_UPDATED', entityType: 'TASK', entityId: task.id, workstream: task.workstream, detail: task.title });
    await notifyTaskUser(task.assigneeId, task.id, 'TASK_ASSIGNED', 'Expo assignment updated', `“${task.title}” was updated. Please review and accept it.`).catch(error => console.error('[expo/assignment update notification]', error));
    res.json(updated);
  } catch (error) { console.error('[expo/acceptance review]', error); fail(res, 'Could not update assignment.', 500); }
});
router.post('/tasks/:id/blocker', async (req: AuthRequest, res) => {
  try {
    const me = await signedAccess(req, res); if (!me) return;
    const task = await prisma.expoTask.findUnique({ where: { id: String(req.params.id) } });
    if (!task || task.assigneeId !== req.userId) return void fail(res, 'Only the assignee can raise a blocker.', 403);
    const reason = clean(req.body.reason, 2000);
    if (reason.length < 15 || task.blockerRaisedAt && !task.blockerResolvedAt) return void fail(res, 'Give a clear reason, or resolve the existing blocker first.');
    const updated = await prisma.expoTask.update({ where: { id: task.id }, data: { blockerReason: reason, blockerRaisedAt: new Date(), blockerResolvedAt: null, events: { create: { actorId: req.userId!, action: 'BLOCKED', detail: reason } } } });
    await audit({ actorId: req.userId!, action: 'TASK_BLOCKED', entityType: 'TASK', entityId: task.id, workstream: task.workstream, detail: task.title });
    const leaders = await prisma.expoMember.findMany({ where: { removedAt: null, OR: [{ role: { in: ['MANAGER','ASSISTANT_MANAGER'] } }, { role: 'LEADER', workstream: task.workstream }] }, select: { userId: true } });
    const results = await Promise.allSettled(leaders.filter(m => m.userId !== req.userId).map(m => notifyTaskUser(m.userId, task.id, 'REVIEW', 'Expo task blocked', `“${task.title}” is blocked: ${reason}`)));
    results.forEach(result => { if (result.status === 'rejected') console.error('[expo/blocker notification]', result.reason); });
    res.json(updated);
  } catch (error) { console.error('[expo/blocker]', error); fail(res, 'Could not report blocker.', 500); }
});
router.patch('/tasks/:id/blocker', async (req: AuthRequest, res) => {
  try {
    const me = await signedAccess(req, res); if (!me) return;
    const task = await prisma.expoTask.findUnique({ where: { id: String(req.params.id) } });
    if (!task || !canManage(me.role) && !(me.role === 'LEADER' && task.workstream === me.workstream) && task.assigneeId !== req.userId) return void fail(res, 'Task access denied.', 403);
    if (!task.blockerRaisedAt || task.blockerResolvedAt) return void fail(res, 'No open blocker.');
    const updated = await prisma.expoTask.update({ where: { id: task.id }, data: { blockerResolvedAt: new Date(), events: { create: { actorId: req.userId!, action: 'BLOCKER_RESOLVED' } } } });
    await audit({ actorId: req.userId!, action: 'TASK_BLOCKER_RESOLVED', entityType: 'TASK', entityId: task.id, workstream: task.workstream, detail: task.title });
    res.json(updated);
  } catch { fail(res, 'Could not resolve blocker.', 500); }
});

router.post('/decisions', async (req: AuthRequest, res) => {
  try {
    const me = await signedAccess(req, res); if (!me) return;
    if (!canManage(me.role) && me.role !== 'LEADER') return void fail(res, 'Decision access denied.', 403);
    const title = clean(req.body.title), detail = clean(req.body.detail, 4000), workstream = clean(req.body.workstream);
    const streams = await getStreams();
    if (!title || detail.length < 10 || workstream && !streams.includes(workstream)) return void fail(res, 'Enter a title, detail and valid workstream.');
    if (me.role === 'LEADER' && workstream !== me.workstream) return void fail(res, 'Use your own workstream.', 403);
    if (req.body.evidenceUrl && !url(req.body.evidenceUrl)) return void fail(res, 'Use a valid evidence link.');
    const decision = await prisma.expoDecision.create({ data: { title, detail, workstream: workstream || null, evidenceUrl: url(req.body.evidenceUrl), decidedById: req.userId! } });
    await audit({ actorId: req.userId!, action: 'DECISION_RECORDED', entityType: 'DECISION', entityId: decision.id, workstream: decision.workstream, detail: title });
    res.json(decision);
  } catch { fail(res, 'Could not save decision.', 500); }
});
router.put('/budgets/:workstream', async (req: AuthRequest, res) => {
  try {
    const me = await signedAccess(req, res);
    if (!me) return;
    if (me.role !== 'MANAGER') return void fail(res, 'Manager access required.', 403);
    const workstream = String(req.params.workstream), amount = Number(req.body.amount);
    const streams = await getStreams();
    if (!streams.includes(workstream) || !Number.isFinite(amount) || amount < 0) return void fail(res, 'Choose a valid workstream and budget.');
    const budget = await prisma.expoBudget.upsert({ where: { workstream }, create: { workstream, amount, updatedById: req.userId! }, update: { amount, updatedById: req.userId! } });
    await audit({ actorId: req.userId!, action: 'BUDGET_SET', entityType: 'BUDGET', entityId: budget.id, workstream, detail: `${amount}` });
    res.json(budget);
  } catch { fail(res, 'Could not save budget.', 500); }
});
router.post('/shift-needs', async (req: AuthRequest, res) => {
  try {
    const me = await signedAccess(req, res); if (!me) return;
    if (!canManage(me.role)) return void fail(res, 'Management access required.', 403);
    const workstream = clean(req.body.workstream), day = clean(req.body.day), startTime = clean(req.body.startTime), endTime = clean(req.body.endTime), minimumPeople = Number(req.body.minimumPeople);
    const streams = await getStreams();
    if (!streams.includes(workstream) || !['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].includes(day) || !/^\d\d:\d\d$/.test(startTime) || !/^\d\d:\d\d$/.test(endTime) || endTime <= startTime || !Number.isInteger(minimumPeople) || minimumPeople < 1 || minimumPeople > 100) return void fail(res, 'Choose valid coverage hours and staffing.');
    const need = await prisma.expoShiftNeed.create({ data: { workstream, day, startTime, endTime, minimumPeople, createdById: req.userId! } });
    await audit({ actorId: req.userId!, action: 'COVERAGE_ADDED', entityType: 'COVERAGE', entityId: need.id, workstream, detail: `${day} ${startTime}–${endTime} · ${minimumPeople} required` });
    res.json(need);
  } catch { fail(res, 'Could not add coverage need.', 500); }
});
router.delete('/shift-needs/:id', async (req: AuthRequest, res) => {
  try {
    const me = await signedAccess(req, res); if (!me) return;
    if (!canManage(me.role)) return void fail(res, 'Management access required.', 403);
    const need = await prisma.expoShiftNeed.delete({ where: { id: String(req.params.id) } });
    await audit({ actorId: req.userId!, action: 'COVERAGE_REMOVED', entityType: 'COVERAGE', entityId: need.id, workstream: need.workstream, detail: `${need.day} ${need.startTime}–${need.endTime}` });
    res.json({ ok: true });
  } catch { fail(res, 'Could not remove coverage need.', 500); }
});

router.post('/meetings', async (req: AuthRequest, res) => {
  try {
    const me = await signedAccess(req, res); if (!me) return;
    if (!canManage(me.role)) return void fail(res, 'Manager or assistant manager access required.', 403);
    const title = clean(req.body.title), meetingUrl = url(req.body.meetingUrl), scheduledAt = new Date(req.body.scheduledAt), agenda = clean(req.body.agenda, 4000);
    if (!title || !meetingUrl || isNaN(scheduledAt.getTime())) return void fail(res, 'Enter a title, valid meeting link and scheduled time.');
    const meeting = await prisma.expoMeeting.create({ data: { title, meetingUrl, scheduledAt, agenda: agenda || null, createdById: req.userId! } });
    const members = await prisma.expoMember.findMany({ where: { removedAt: null }, select: { userId: true } });
    await Promise.allSettled(members.filter(member => member.userId !== req.userId).map(member => createNotification({ userId: member.userId, type: 'ANNOUNCEMENT', title: 'New Malakand Expo meeting', body: `${title} · ${scheduledAt.toLocaleString('en-PK', { timeZone: 'Asia/Karachi' })}`, linkPath: '/malakand-expo?tab=meetings', entityId: meeting.id })));
    await audit({ actorId: req.userId!, action: 'MEETING_SCHEDULED', entityType: 'MEETING', entityId: meeting.id, detail: title });
    res.json(meeting);
  } catch (error) { console.error('[expo/meeting]', error); fail(res, 'Could not schedule the meeting.', 500); }
});
router.delete('/meetings/:id', async (req: AuthRequest, res) => {
  try { const me = await signedAccess(req, res); if (!me) return; if (!canManage(me.role)) return void fail(res, 'Manager or assistant manager access required.', 403); const meeting = await prisma.expoMeeting.delete({ where: { id: String(req.params.id) } }); await audit({ actorId: req.userId!, action: 'MEETING_REMOVED', entityType: 'MEETING', entityId: meeting.id, detail: meeting.title }); res.json({ ok: true }); } catch { fail(res, 'Could not remove the meeting.', 500); }
});
router.put('/meetings/:id/attendance', async (req: AuthRequest, res) => {
  try { const me = await signedAccess(req, res); if (!me) return; if (!canManage(me.role)) return void fail(res, 'Manager or assistant manager access required.', 403); const records = Array.isArray(req.body.records) ? req.body.records : []; await Promise.all(records.map((record: { userId?: string; status?: string; note?: string }) => record.userId && ['PRESENT','ABSENT'].includes(String(record.status)) ? prisma.expoMeetingAttendance.upsert({ where: { meetingId_userId: { meetingId: String(req.params.id), userId: record.userId } }, create: { meetingId: String(req.params.id), userId: record.userId, status: String(record.status), note: clean(record.note, 1000) || null, recordedById: req.userId! }, update: { status: String(record.status), note: clean(record.note, 1000) || null, recordedById: req.userId! } }) : Promise.resolve())); await audit({ actorId: req.userId!, action: 'ATTENDANCE_RECORDED', entityType: 'MEETING', entityId: String(req.params.id), detail: `${records.length} attendance records` }); res.json({ ok: true }); } catch { fail(res, 'Could not save attendance.', 500); }
});
router.post('/suggestions', async (req: AuthRequest, res) => {
  try { if (!await signedAccess(req, res)) return; const title = clean(req.body.title), detail = clean(req.body.detail, 4000); if (!title || detail.length < 15) return void fail(res, 'Enter a title and suggestion of at least 15 characters.'); const suggestion = await prisma.expoSuggestion.create({ data: { userId: req.userId!, title, detail } }); await audit({ actorId: req.userId!, action: 'SUGGESTION_SUBMITTED', entityType: 'SUGGESTION', entityId: suggestion.id, detail: title }); res.json(suggestion); } catch { fail(res, 'Could not submit suggestion.', 500); }
});
router.patch('/suggestions/:id', async (req: AuthRequest, res) => {
  try { const me = await signedAccess(req, res); if (!me) return; if (me.role !== 'MANAGER') return void fail(res, 'Manager review required.', 403); const status = clean(req.body.status); if (!['APPROVED','DECLINED','IN_PROGRESS'].includes(status)) return void fail(res, 'Choose a valid review status.'); const suggestion = await prisma.expoSuggestion.update({ where: { id: String(req.params.id) }, data: { status, managerNote: clean(req.body.managerNote, 2000) || null, reviewedById: req.userId!, reviewedAt: new Date() } }); await createNotification({ userId: suggestion.userId, type: 'ANNOUNCEMENT', title: 'Your Expo suggestion was reviewed', body: `${suggestion.title} · ${status.replace('_', ' ')}`, linkPath: '/malakand-expo?tab=suggestions', entityId: suggestion.id }); await audit({ actorId: req.userId!, action: `SUGGESTION_${status}`, entityType: 'SUGGESTION', entityId: suggestion.id, detail: suggestion.title }); res.json(suggestion); } catch { fail(res, 'Could not review suggestion.', 500); }
});
router.post('/tickets', async (req: AuthRequest, res) => {
  try { const me = await signedAccess(req, res); if (!me) return; if (me.role === 'MANAGER' || me.role === 'ASSISTANT_MANAGER') return void fail(res, 'Use the project management workflow for management requests.', 403); const title = clean(req.body.title), detail = clean(req.body.detail, 4000); if (!title || detail.length < 15) return void fail(res, 'Enter a title and details of at least 15 characters.'); const ticket = await prisma.expoSupportTicket.create({ data: { userId: req.userId!, title, detail } }); const reviewers = await prisma.expoMember.findMany({ where: { removedAt: null, role: { in: ['MANAGER','ASSISTANT_MANAGER'] } }, select: { userId: true } }); await Promise.allSettled(reviewers.map(reviewer => createNotification({ userId: reviewer.userId, type: 'ANNOUNCEMENT', title: 'New Expo support ticket', body: title, linkPath: '/malakand-expo?tab=support', entityId: ticket.id }))); await audit({ actorId: req.userId!, action: 'TICKET_OPENED', entityType: 'TICKET', entityId: ticket.id, detail: title }); res.json(ticket); } catch { fail(res, 'Could not open support ticket.', 500); }
});
router.patch('/tickets/:id', async (req: AuthRequest, res) => {
  try { const me = await signedAccess(req, res); if (!me) return; if (!canManage(me.role)) return void fail(res, 'Management access required.', 403); const status = clean(req.body.status); if (!['OPEN','IN_PROGRESS','RESOLVED','CLOSED'].includes(status)) return void fail(res, 'Choose a valid ticket status.'); const ticket = await prisma.expoSupportTicket.update({ where: { id: String(req.params.id) }, data: { status, managerNote: clean(req.body.managerNote, 2000) || null, updatedById: req.userId! } }); await createNotification({ userId: ticket.userId, type: 'ANNOUNCEMENT', title: 'Your Expo support ticket was updated', body: `${ticket.title} · ${status.replace('_', ' ')}${ticket.managerNote ? ` · ${ticket.managerNote}` : ''}`, linkPath: '/malakand-expo?tab=support', entityId: ticket.id }); await audit({ actorId: req.userId!, action: `TICKET_${status}`, entityType: 'TICKET', entityId: ticket.id, detail: ticket.title }); res.json(ticket); } catch { fail(res, 'Could not update ticket.', 500); }
});
export default router;
