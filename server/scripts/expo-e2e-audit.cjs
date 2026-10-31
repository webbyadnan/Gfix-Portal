require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const prefix = 'codex-expo-e2e-';
const knownRequestIds = [
  'cmvw0osyl00198wamdr3xwfpg',
  'cmvw0v53f001kgu81p340s57u',
  'cmvw0zaa9001k1rmgj9ien9bw',
  'cmvw1erp2001k9in4fdl5ys0e',
  'cmvwcixl6003o9in4cpp8ggbx',
];
const knownShiftIds = [
  'cmvw0ouh5001a8wamg0x63170',
  'cmvw0v6mm001lgu81acsrssbt',
  'cmvw0zbrx001l1rmgbo7qk6wc',
  'cmvw1etsh001l9in43fsbq6tk',
  'cmvwcj0b6003p9in4q04jclxg',
];
(async () => {
  const markedUsers = await prisma.user.findMany({ where: { email: { startsWith: prefix } }, select: { id: true } });
  const counts = {
    users: markedUsers.length,
    departments: await prisma.department.count({ where: { name: { startsWith: prefix } } }),
    membersForMarkedUsers: await prisma.expoMember.count({ where: { userId: { in: markedUsers.map(user => user.id) } } }),
    tasks: await prisma.expoTask.count({ where: { title: { startsWith: prefix } } }),
    taskEventsForMarkedTasks: await prisma.expoTaskEvent.count({ where: { task: { title: { startsWith: prefix } } } }),
    resources: await prisma.expoResource.count({ where: { title: { startsWith: prefix } } }),
    expenses: await prisma.expoExpense.count({ where: { title: { startsWith: prefix } } }),
    budgets: await prisma.expoBudget.count({ where: { workstream: { startsWith: prefix } } }),
    decisions: await prisma.expoDecision.count({ where: { title: { startsWith: prefix } } }),
    requestsByKnownId: await prisma.expoRequest.count({ where: { id: { in: knownRequestIds } } }),
    shiftNeedsByKnownId: await prisma.expoShiftNeed.count({ where: { id: { in: knownShiftIds } } }),
    notificationsContainingMarker: await prisma.notification.count({ where: { OR: [{ title: { contains: prefix } }, { body: { contains: prefix } }] } }),
    activityContainingMarker: await prisma.activityLog.count({ where: { summary: { contains: prefix } } }),
  };
  console.log(JSON.stringify(counts, null, 2));
  if (Object.values(counts).some(value => value !== 0)) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
