/* Offline check of the global Expo overdue job; never connects to the hosted DB. */
require('ts-node/register');
const assert = require('node:assert/strict');
const path = require('node:path');

const prismaPath = require.resolve(path.join(__dirname, '../src/lib/prisma.ts'));
const member = { userId: 'dummy-member', overdueCount: 0, removedAt: null };
const tasks = [
  { id: 'late-1', assigneeId: member.userId, status: 'TODO', overdueRecordedAt: null },
  { id: 'late-2', assigneeId: member.userId, status: 'IN_PROGRESS', overdueRecordedAt: null },
  { id: 'late-3', assigneeId: member.userId, status: 'TODO', overdueRecordedAt: null },
  { id: 'review-1', assigneeId: member.userId, status: 'REVIEW', overdueRecordedAt: null },
];
const fake = {
  expoTask: {
    findMany: async ({ where }) => {
      assert.deepEqual(where.status.in, ['TODO', 'IN_PROGRESS']);
      return tasks.filter(task => where.status.in.includes(task.status) && !task.overdueRecordedAt);
    },
    updateMany: async ({ where, data }) => {
      const task = tasks.find(item => item.id === where.id);
      if (!task || task.overdueRecordedAt || !where.status.in.includes(task.status)) return { count: 0 };
      task.overdueRecordedAt = data.overdueRecordedAt;
      return { count: 1 };
    },
  },
  expoMember: {
    updateMany: async ({ where, data }) => {
      if (where.userId === member.userId && !member.removedAt) {
        member.overdueCount += data.overdueCount.increment;
        return { count: 1 };
      }
      if (where.overdueCount?.gte === 3 && member.overdueCount >= 3 && !member.removedAt) {
        member.removedAt = data.removedAt;
        return { count: 1 };
      }
      return { count: 0 };
    },
  },
};
fake.$transaction = async callback => callback(fake);
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: { prisma: fake } };
const { runExpoOverdueCheck } = require('../src/jobs/expoOverdue.ts');

(async () => {
  await runExpoOverdueCheck();
  assert.equal(member.overdueCount, 3, 'three missed tasks increment the count');
  assert.ok(member.removedAt instanceof Date, 'membership removed at three misses');
  assert.equal(tasks[3].overdueRecordedAt, null, 'review task does not count');
  await runExpoOverdueCheck();
  assert.equal(member.overdueCount, 3, 'repeat sweep does not double count');
  console.log('4/4 offline overdue checks passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
