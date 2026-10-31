/* Temporary full-module Malakand Expo browser fixture. Run from server/: node scripts/expo-ui-fixture.cjs */
require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const prisma = new PrismaClient();
const marker = `codex-expo-ui-${crypto.randomBytes(6).toString('hex')}`;
const credentialPath = path.join(os.tmpdir(), `${marker}.json`);
const ids = { users: [], departments: [] };
const signatureData = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/wZkAAAAASUVORK5CYII=';
const inDays = days => new Date(Date.now() + days * 86400000);
let setupComplete = false;

async function cleanup() {
  const userIds = ids.users;
  const filters = { OR: [{ title: { startsWith: marker } }, { assigneeId: { in: userIds } }, { createdById: { in: userIds } }] };
  const taskIds = (await prisma.expoTask.findMany({ where: filters, select: { id: true } })).map(task => task.id);
  await prisma.notification.deleteMany({ where: { OR: [{ userId: { in: userIds } }, { entityId: { in: taskIds } }, { body: { contains: marker } }] } });
  await prisma.expoTask.deleteMany({ where: { id: { in: taskIds } } });
  await prisma.expoResource.deleteMany({ where: { OR: [{ title: { startsWith: marker } }, { createdById: { in: userIds } }] } });
  await prisma.expoExpense.deleteMany({ where: { OR: [{ title: { startsWith: marker } }, { createdById: { in: userIds } }] } });
  await prisma.expoRequest.deleteMany({ where: { OR: [{ userId: { in: userIds } }, { reason: { contains: marker } }] } });
  await prisma.expoDecision.deleteMany({ where: { OR: [{ title: { startsWith: marker } }, { decidedById: { in: userIds } }] } });
  await prisma.expoShiftNeed.deleteMany({ where: { OR: [{ createdById: { in: userIds } }, { workstream: { startsWith: marker } }] } });
  await prisma.expoBudget.deleteMany({ where: { workstream: { startsWith: marker }, updatedById: { in: userIds } } });
  await prisma.expoMember.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.activityLog.deleteMany({ where: { actorId: { in: userIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds }, email: { startsWith: marker } } });
  await prisma.department.deleteMany({ where: { id: { in: ids.departments }, name: { startsWith: marker } } });
  const counts = {
    users: await prisma.user.count({ where: { email: { startsWith: marker } } }),
    departments: await prisma.department.count({ where: { name: { startsWith: marker } } }),
    tasks: await prisma.expoTask.count({ where: { title: { startsWith: marker } } }),
    resources: await prisma.expoResource.count({ where: { title: { startsWith: marker } } }),
    expenses: await prisma.expoExpense.count({ where: { title: { startsWith: marker } } }),
    decisions: await prisma.expoDecision.count({ where: { title: { startsWith: marker } } }),
    budgets: await prisma.expoBudget.count({ where: { workstream: { startsWith: marker } } }),
    notifications: await prisma.notification.count({ where: { body: { contains: marker } } }),
  };
  console.log(`EXPO_UI_CLEANUP ${JSON.stringify(counts)}`);
  if (Object.values(counts).some(value => value !== 0)) throw Error('Fixture cleanup left marked records');
}

async function seed() {
  const primary = await prisma.department.findFirst({ select: { name: true }, orderBy: { name: 'asc' } });
  if (!primary) throw Error('No existing department for fixture');
  const other = await prisma.department.create({ data: { name: `${marker}-Other Stream`, description: 'Temporary Expo UI fixture' } });
  ids.departments.push(other.id);
  const password = crypto.randomBytes(18).toString('base64url');
  const passwordHash = await bcrypt.hash(password, 12);
  const users = {};
  for (const [key, baseRole, expoRole, workstream] of [
    ['manager', 'CEO', 'MANAGER', null],
    ['assistant', 'MD', 'ASSISTANT_MANAGER', null],
    ['leader', 'LEADER', 'LEADER', primary.name],
    ['member', 'TEAM', 'MEMBER', primary.name],
  ]) {
    const email = `${marker}-${key}@example.invalid`;
    const user = await prisma.user.create({ data: { email, name: `Expo UI ${key}`, passwordHash, role: baseRole } });
    ids.users.push(user.id);
    users[key] = { id: user.id, email };
    await prisma.expoMember.create({ data: { userId: user.id, role: expoRole, workstream, agreedAt: new Date(), agreementVersion: '2026-10-31', agreementText: 'Temporary Expo UI test agreement', workingDays: ['Mon','Tue','Wed','Thu','Fri'], workStart: '09:00', workEnd: '17:00', timeZone: 'Asia/Karachi', signatureData } });
  }
  const taskSpecs = [
    ['Assigned task', 'TODO', users.member.id, primary.name, 'PENDING'],
    ['In progress task', 'IN_PROGRESS', users.member.id, primary.name, 'ACCEPTED'],
    ['Awaiting approval', 'REVIEW', users.member.id, primary.name, 'ACCEPTED'],
    ['Completed task', 'DONE', users.member.id, primary.name, 'ACCEPTED'],
    ['Leader own task', 'IN_PROGRESS', users.leader.id, primary.name, 'ACCEPTED'],
    ['Other department task', 'TODO', users.assistant.id, other.name, 'PENDING'],
  ];
  const tasks = {};
  for (const [label, status, assigneeId, workstream, acceptanceStatus] of taskSpecs) {
    const task = await prisma.expoTask.create({ data: { title: `${marker} ${label}`, description: `Temporary browser test: ${label}.`, status, workstream, assigneeId, createdById: users.manager.id, acceptanceStatus, acceptedAt: acceptanceStatus === 'ACCEPTED' ? new Date() : null, priority: label === 'Awaiting approval' ? 'HIGH' : 'NORMAL', dueDate: inDays(3), linkUrl: 'https://example.com/expo-reference', linkLabel: 'Reference link', submissionUrl: status === 'REVIEW' || status === 'DONE' ? 'https://example.com/submission' : null, reviewedAt: status === 'DONE' ? new Date() : null, events: { create: { actorId: users.manager.id, action: 'ASSIGNED', detail: `Assigned ${label}` } } } });
    tasks[label] = task.id;
  }
  await prisma.expoResource.createMany({ data: [
    { title: `${marker} Operations link`, url: 'https://example.com/operations', category: primary.name, createdById: users.manager.id },
    { title: `${marker} General link`, url: 'https://example.com/general', category: 'General', createdById: users.assistant.id },
    { title: `${marker} Finance link`, url: 'https://example.com/finance', category: 'Finance', createdById: users.manager.id },
  ] });
  await prisma.expoExpense.createMany({ data: [
    { title: `${marker} Pending expense`, amount: 125, category: other.name, status: 'PENDING', linkUrl: 'https://example.com/receipt-pending', createdById: users.manager.id },
    { title: `${marker} Approved expense`, amount: 240, category: other.name, status: 'APPROVED', linkUrl: 'https://example.com/receipt-approved', createdById: users.manager.id },
  ] });
  await prisma.expoBudget.create({ data: { workstream: other.name, amount: 2000, updatedById: users.manager.id } });
  await prisma.expoRequest.createMany({ data: [
    { userId: users.member.id, kind: 'LEAVE', startAt: inDays(5), endAt: inDays(6), reason: `${marker} Planned family leave with advance notice.`, status: 'PENDING' },
    { userId: users.leader.id, kind: 'WITHDRAWAL', reason: `${marker} Withdrawal request for browser testing with supporting proof.`, proofUrl: 'https://example.com/proof', status: 'PENDING' },
  ] });
  await prisma.expoDecision.createMany({ data: [
    { title: `${marker} Department decision`, detail: 'Use the approved event layout for the main hall.', workstream: primary.name, evidenceUrl: 'https://example.com/decision-proof', decidedById: users.leader.id },
    { title: `${marker} Project decision`, detail: 'Confirm the final event timeline with all teams.', workstream: null, decidedById: users.manager.id },
  ] });
  await prisma.expoShiftNeed.create({ data: { workstream: primary.name, day: 'Mon', startTime: '09:00', endTime: '13:00', minimumPeople: 2, createdById: users.assistant.id } });
  await prisma.notification.createMany({ data: [
    { userId: users.member.id, type: 'TASK_ASSIGNED', title: 'Expo task assigned', body: `${marker} Assigned task is ready.`, linkPath: `/malakand-expo?tab=tasks&task=${tasks['Assigned task']}`, entityId: tasks['Assigned task'] },
    { userId: users.leader.id, type: 'REVIEW', title: 'Expo task needs review', body: `${marker} Awaiting approval.`, linkPath: `/malakand-expo?tab=tasks&task=${tasks['Awaiting approval']}`, entityId: tasks['Awaiting approval'] },
    { userId: users.assistant.id, type: 'REVIEW', title: 'Expo task needs review', body: `${marker} Awaiting approval.`, linkPath: `/malakand-expo?tab=tasks&task=${tasks['Awaiting approval']}`, entityId: tasks['Awaiting approval'] },
    { userId: users.manager.id, type: 'REVIEW', title: 'Expo task needs review', body: `${marker} Awaiting approval.`, linkPath: `/malakand-expo?tab=tasks&task=${tasks['Awaiting approval']}`, entityId: tasks['Awaiting approval'] },
  ] });
  fs.writeFileSync(credentialPath, JSON.stringify({ marker, password, accounts: users, primaryStream: primary.name, otherStream: other.name, taskIds: tasks }, null, 2), { mode: 0o600 });
  setupComplete = true;
  console.log(`EXPO_UI_FIXTURE_READY ${credentialPath}`);
  console.log(`EXPO_UI_FIXTURE_MARKER ${marker}`);
}

(async () => {
  try {
    await seed();
    await new Promise(resolve => {
      const timeout = setTimeout(resolve, 20 * 60_000);
      process.stdin.setEncoding('utf8');
      process.stdin.resume();
      process.stdin.on('data', input => { if (input.trim().toLowerCase() === 'done') { clearTimeout(timeout); resolve(); } });
    });
  } catch (error) { console.error('EXPO_UI_FIXTURE_ERROR', error); process.exitCode = 1; }
  finally {
    process.stdin.pause();
    try { await cleanup(); }
    catch (error) { console.error('EXPO_UI_CLEANUP_ERROR', error); process.exitCode = 1; }
    if (fs.existsSync(credentialPath)) fs.unlinkSync(credentialPath);
    await prisma.$disconnect();
    console.log(`EXPO_UI_FIXTURE_FINISHED ${setupComplete ? 'after hold' : 'during setup'}`);
  }
})();
