/* Targeted hosted-database Expo smoke test. Run with: node scripts/expo-e2e.cjs */
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const ImageKit = require('imagekit');
const fs = require('fs');
const os = require('os');
const path = require('path');

const prisma = new PrismaClient();
const base = process.env.EXPO_E2E_API || 'http://127.0.0.1:4000/api';
const run = `codex-expo-e2e-${crypto.randomBytes(6).toString('hex')}`;
const ids = {};
const created = { users: [], tasks: [], resources: [], expenses: [], requests: [], decisions: [], shifts: [], files: [], budgets: [], departments: [] };
const results = [];
const fixturePath = path.join(os.tmpdir(), `${run}-ui.json`);
const signatureData = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/wZkAAAAASUVORK5CYII=';

function assert(ok, label, detail) {
  results.push({ label, pass: !!ok, detail: ok ? undefined : detail });
  if (!ok) throw Error(`${label}: ${detail || 'failed'}`);
}
async function api(who, method, path, body, expected = 200) {
  const response = await fetch(`${base}${path}`, { method, headers: { authorization: `Bearer ${ids[who].token}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
  const data = await response.json().catch(() => ({}));
  assert(response.status === expected, `${who} ${method} ${path} → ${expected}`, `${response.status}: ${JSON.stringify(data).slice(0, 500)}`);
  return data;
}
async function login(who, password) {
  const response = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: ids[who].email, password }), signal: AbortSignal.timeout(20000) });
  const data = await response.json().catch(() => ({}));
  assert(response.status === 200 && !!data.token, `${who} can log in`, `${response.status}: ${JSON.stringify(data)}`);
  ids[who].token = data.token;
}
async function cleanup() {
  const cleanupErrors = [];
  if (created.files.length) {
    const imagekit = new ImageKit({ publicKey: process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY, privateKey: process.env.IMAGEKIT_PRIVATE_KEY, urlEndpoint: process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT });
    for (const fileId of created.files) {
      try {
        await imagekit.deleteFile(fileId);
        let exists = false;
        try { await imagekit.getFileDetails(fileId); exists = true; } catch { /* expected after deletion */ }
        assert(!exists, 'Uploaded test file removed from ImageKit', fileId);
      } catch (error) { cleanupErrors.push(`ImageKit ${fileId}: ${error.message}`); }
    }
  }
  const userIds = created.users;
  const taskIds = created.tasks;
  const steps = [
    () => prisma.notification.deleteMany({ where: { OR: [{ userId: { in: userIds } }, { entityId: { in: taskIds } }] } }),
    () => prisma.expoTask.deleteMany({ where: { id: { in: taskIds } } }),
    () => prisma.expoResource.deleteMany({ where: { id: { in: created.resources } } }),
    () => prisma.expoExpense.deleteMany({ where: { id: { in: created.expenses } } }),
    () => prisma.expoRequest.deleteMany({ where: { id: { in: created.requests } } }),
    () => prisma.expoDecision.deleteMany({ where: { id: { in: created.decisions } } }),
    () => prisma.expoShiftNeed.deleteMany({ where: { id: { in: created.shifts } } }),
    () => prisma.expoBudget.deleteMany({ where: { workstream: { in: created.budgets } } }),
    () => prisma.expoMember.deleteMany({ where: { userId: { in: userIds } } }),
    () => prisma.activityLog.deleteMany({ where: { actorId: { in: userIds } } }),
    () => prisma.user.deleteMany({ where: { id: { in: userIds }, email: { startsWith: run } } }),
    () => prisma.department.deleteMany({ where: { id: { in: created.departments }, name: { startsWith: run } } }),
  ];
  for (const step of steps) await step();
  const leftovers = await prisma.user.count({ where: { email: { startsWith: run } } });
  assert(leftovers === 0, 'All test accounts removed', `${leftovers} left`);
  if (cleanupErrors.length) throw Error(cleanupErrors.join('; '));
}

async function main() {
  const health = await fetch(`${new URL(base).origin}/health`, { signal: AbortSignal.timeout(10000) }).catch(() => null);
  assert(!!health, 'Local API reachable');
  const stream = (await prisma.department.findFirst({ select: { name: true }, orderBy: { name: 'asc' } }))?.name;
  assert(!!stream, 'Existing department available');
  const password = crypto.randomBytes(18).toString('base64url');
  const passwordHash = await bcrypt.hash(password, 12);
  for (const [who, role] of [['manager','CEO'], ['assistant','MD'], ['leader','LEADER'], ['member','TEAM'], ['invitee','TEAM']]) {
    const email = `${run}-${who}@example.invalid`;
    const user = await prisma.user.create({ data: { email, name: `${run} ${who}`, passwordHash, role } });
    created.users.push(user.id);
    ids[who] = { id: user.id, email };
  }
  for (const [who, role] of [['manager','MANAGER'], ['assistant','ASSISTANT_MANAGER'], ['leader','LEADER'], ['member','MEMBER']]) {
    await prisma.expoMember.create({ data: { userId: ids[who].id, role, workstream: who === 'leader' || who === 'member' ? stream : null } });
    await login(who, password);
    const before = await api(who, 'GET', '/expo');
    assert(!!before.agreement && !before.tasks, `${who} gated by agreement`);
    await api(who, 'POST', '/expo/agreement', { workingDays: ['Mon','Tue','Wed','Thu','Fri'], workStart: '09:00', workEnd: '17:00', timeZone: 'Asia/Karachi', signatureData });
  }
  const manager = await api('manager', 'GET', '/expo');
  assert(manager.me.role === 'MANAGER' && manager.members.some(m => m.userId === ids.member.id), 'Manager sees project roster');
  const invited = await api('manager', 'POST', '/expo/members', { userId: ids.invitee.id, role: 'MEMBER', workstream: stream });
  assert(invited.userId === ids.invitee.id && invited.notificationSent === true, 'Manager adds an Expo member');
  const inviteNotice = await prisma.notification.findFirst({ where: { userId: ids.invitee.id, type: 'ANNOUNCEMENT', entityId: invited.id } });
  assert(!!inviteNotice && inviteNotice.linkPath === '/malakand-expo', 'Invitee receives in-app project notification');
  await api('manager', 'DELETE', `/expo/members/${ids.invitee.id}`);
  await api('member', 'POST', '/expo/tasks', { title: run, workstream: stream, assigneeId: ids.member.id }, 403);
  await api('member', 'POST', '/expo/members', { userId: ids.member.id, role: 'MEMBER', workstream: stream }, 403);
  await api('member', 'DELETE', `/expo/members/${ids.leader.id}`, undefined, 403);
  const task = await api('manager', 'POST', '/expo/tasks', { title: run, workstream: stream, assigneeId: ids.member.id, linkUrl: 'https://example.com/reference', dueDate: new Date(Date.now() + 86400000).toISOString() });
  created.tasks.push(task.id);
  assert(task.notificationSent, 'Task assignment notification sent');
  const assigned = await prisma.notification.findFirst({ where: { userId: ids.member.id, entityId: task.id, type: 'TASK_ASSIGNED' }, orderBy: { createdAt: 'desc' } });
  assert(!!assigned && assigned.linkPath === `/malakand-expo?tab=tasks&task=${task.id}`, 'Member receives direct task notification link');
  const visible = await api('member', 'GET', '/expo');
  assert(visible.tasks.every(t => t.assigneeId === ids.member.id) && visible.members.length === 1 && visible.resources.length === 0 && visible.expenses.length === 0, 'Member sees only own tasks and progress');
  await api('member', 'PATCH', `/expo/tasks/${task.id}/status`, { status: 'IN_PROGRESS' }, 403);
  await api('member', 'POST', `/expo/tasks/${task.id}/acceptance`, { decision: 'ACCEPTED' });
  await api('member', 'PATCH', `/expo/tasks/${task.id}/status`, { status: 'IN_PROGRESS' });
  await api('member', 'PATCH', `/expo/tasks/${task.id}/status`, { status: 'REVIEW', submissionUrl: 'https://example.com/evidence' });
  const leaderReview = await prisma.notification.findFirst({ where: { userId: ids.leader.id, entityId: task.id, type: 'REVIEW' } });
  assert(!!leaderReview, 'Leader receives approval notification');
  await api('leader', 'PATCH', `/expo/tasks/${task.id}/status`, { status: 'IN_PROGRESS', reason: 'Please include the final source file.' });
  const changes = await prisma.notification.findFirst({ where: { userId: ids.member.id, entityId: task.id, title: { contains: 'Changes requested' } } });
  assert(!!changes, 'Member receives changes notification');
  await api('member', 'PATCH', `/expo/tasks/${task.id}/status`, { status: 'REVIEW', submissionUrl: 'https://example.com/final-evidence' });
  await api('assistant', 'PATCH', `/expo/tasks/${task.id}/status`, { status: 'DONE' });
  const approved = await prisma.notification.findFirst({ where: { userId: ids.member.id, entityId: task.id, title: { contains: 'approved' } } });
  assert(!!approved, 'Member receives approval notification');
  const own = await api('leader', 'POST', '/expo/tasks', { title: `${run}-leader`, workstream: stream, assigneeId: ids.leader.id });
  created.tasks.push(own.id);
  await api('leader', 'POST', `/expo/tasks/${own.id}/acceptance`, { decision: 'ACCEPTED' });
  await api('leader', 'PATCH', `/expo/tasks/${own.id}/status`, { status: 'IN_PROGRESS' });
  await api('leader', 'PATCH', `/expo/tasks/${own.id}/status`, { status: 'REVIEW', submissionUrl: 'https://example.com/leader-work' });
  await api('leader', 'PATCH', `/expo/tasks/${own.id}/status`, { status: 'DONE' }, 403);
  await api('manager', 'PATCH', `/expo/tasks/${own.id}/status`, { status: 'DONE' });
  const leaderView = await api('leader', 'GET', '/expo');
  assert(leaderView.tasks.some(t => t.id === own.id) && leaderView.members.every(m => m.workstream === stream) && leaderView.expenses.length === 0, 'Leader sees own stream and can self assign');
  const link = await api('assistant', 'POST', '/expo/resources', { title: run, url: 'https://example.com/expo', category: stream });
  created.resources.push(link.id);
  await api('assistant', 'POST', '/expo/resources', { title: run, url: 'https://example.com/finance', category: 'Finance' }, 403);
  await api('assistant', 'POST', '/expo/expenses', { title: run, amount: 25, category: stream }, 403);
  const finance = await api('manager', 'POST', '/expo/expenses', { title: run, amount: 25, category: stream, linkUrl: 'https://example.com/receipt' });
  created.expenses.push(finance.id);
  await api('assistant', 'PATCH', `/expo/expenses/${finance.id}`, { status: 'APPROVED' }, 403);
  await api('manager', 'PATCH', `/expo/expenses/${finance.id}`, { status: 'APPROVED' });
  const assistantView = await api('assistant', 'GET', '/expo');
  assert(assistantView.expenses.length === 0 && assistantView.resources.some(r => r.id === link.id), 'Assistant sees operations but no finance');
  const managerView = await api('manager', 'GET', '/expo');
  assert(managerView.expenses.some(e => e.id === finance.id && e.status === 'APPROVED'), 'Manager sees approved finance expense');
  const temporaryStream = `${run}-budget`;
  const temporaryDepartment = await prisma.department.create({ data: { name: temporaryStream } });
  created.departments.push(temporaryDepartment.id);
  const priorBudget = await prisma.expoBudget.findUnique({ where: { workstream: temporaryStream } });
  assert(!priorBudget, 'Budget test workstream has no existing budget');
  created.budgets.push(temporaryStream);
  const budget = await api('manager', 'PUT', `/expo/budgets/${encodeURIComponent(temporaryStream)}`, { amount: 725 });
  const budgetView = await api('manager', 'GET', '/expo');
  assert(budgetView.budgets.some(b => b.workstream === temporaryStream && b.amount === 725), 'Manager sets and reads a new budget');
  const leave = await api('member', 'POST', '/expo/requests', { kind: 'LEAVE', reason: 'Planned leave for the test run with enough advance notice.', startAt: new Date(Date.now() + 3 * 86400000).toISOString(), endAt: new Date(Date.now() + 4 * 86400000).toISOString() });
  created.requests.push(leave.id);
  await api('manager', 'PATCH', `/expo/requests/${leave.id}`, { status: 'APPROVED' });
  const need = await api('assistant', 'POST', '/expo/shift-needs', { workstream: stream, day: 'Mon', startTime: '09:00', endTime: '12:00', minimumPeople: 2 });
  created.shifts.push(need.id);
  await api('assistant', 'DELETE', `/expo/shift-needs/${need.id}`);
  await api('member', 'PUT', `/expo/budgets/${encodeURIComponent(stream)}`, { amount: 100 }, 403);
  const invalidFile = new FormData();
  invalidFile.set('file', new Blob(['x'], { type: 'image/png' }), 'invalid.png');
  const invalidUpload = await fetch(`${base}/expo/reference-upload`, { method: 'POST', headers: { authorization: `Bearer ${ids.member.token}` }, body: invalidFile, signal: AbortSignal.timeout(10000) });
  assert(invalidUpload.status === 400, 'Unsupported attachment extension rejected', `${invalidUpload.status}: ${(await invalidUpload.text()).slice(0, 200)}`);
  if (process.env.IMAGEKIT_PRIVATE_KEY && process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY && process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT) {
    const validFile = new FormData();
    validFile.set('file', new Blob([`Temporary Expo E2E reference ${run}\n`], { type: 'text/plain' }), `${run}.txt`);
    const upload = await fetch(`${base}/expo/reference-upload`, { method: 'POST', headers: { authorization: `Bearer ${ids.member.token}` }, body: validFile, signal: AbortSignal.timeout(30000) });
    const uploaded = await upload.json().catch(() => ({}));
    if (uploaded.fileId) created.files.push(uploaded.fileId);
    assert(upload.status === 200 && !!uploaded.fileId && !!uploaded.url, 'Valid text attachment uploaded with cleanup ID', `${upload.status}: ${JSON.stringify(uploaded).slice(0, 300)}`);
  }
  const eventTask = await prisma.expoTask.findUnique({ where: { id: task.id }, include: { events: true } });
  assert(eventTask.events.length >= 6, 'Task activity recorded');
  if (process.env.EXPO_E2E_UI_HOLD === '1') {
    fs.writeFileSync(fixturePath, JSON.stringify({ base, run, password, accounts: Object.fromEntries(Object.entries(ids).map(([role, account]) => [role, { email: account.email, id: account.id }])) }, null, 2), { mode: 0o600 });
    console.log(`UI_FIXTURE_READY ${fixturePath}`);
    const until = Date.now() + 10 * 60_000;
    while (fs.existsSync(fixturePath) && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 1000));
  }
}

(async () => {
  try { await main(); }
  catch (error) { console.error('TEST FAILURE:', error.message); process.exitCode = 1; }
  finally {
    try { await cleanup(); }
    catch (error) { console.error('CLEANUP FAILURE:', error); process.exitCode = 1; }
    if (fs.existsSync(fixturePath)) fs.unlinkSync(fixturePath);
    console.log(JSON.stringify({ run, passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass).length, checks: results }, null, 2));
    await prisma.$disconnect();
  }
})();
