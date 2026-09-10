import { prisma } from './prisma';
import { cached } from './cache';
import { aggregateRanks } from './rankHelper';

/**
 * Builds the comprehensive "what the assistant knows about you and your team"
 * block injected into the support AI's system prompt.
 *
 * Gives the AI overall awareness of the authenticated user:
 * - Profile identity, role, and exact portal permissions
 * - Department colleagues and team members
 * - Direct leader / supervisor
 * - Active projects and project tasks
 * - Assigned tasks and pending approval tasks
 * - Attendance, leave balances, performance reviews, upcoming meetings
 * - Portal announcements and leaderboard ranking
 */

/** Long enough that a multi-question conversation doesn't re-run every query,
 *  short enough that a task completed mid-chat isn't stale for long. */
const CONTEXT_TTL_MS = 60 * 1000;

/** Task.priority is an Int in the schema. Sent as a digit, the model parrots
 *  "priority 3" back at the user, which means nothing to them. */
const PRIORITY_WORDS: Record<number, string> = {
  1: 'Low',
  2: 'Medium',
  3: 'High',
  4: 'Urgent',
};

const MAX_TASKS = 15;
const MAX_LEAVE = 5;
const MAX_MEETINGS = 5;
const MAX_PROJECTS = 8;
const MAX_ANNOUNCEMENTS = 3;

/** ISO date only — unambiguous for a model, unlike locale-formatted dates. */
function isoDate(d: Date | null | undefined): string {
  return d ? d.toISOString().slice(0, 10) : 'no date set';
}

function titleCase(s: string): string {
  return s.charAt(0) + s.slice(1).toLowerCase();
}

function getUserPermissions(user: {
  role: string;
  isOM: boolean;
  isSubOM: boolean;
  isSupportAgent: boolean;
  isCoLeader: boolean;
}): string[] {
  const perms: string[] = [];

  // Primary Role Permissions
  if (user.role === 'CEO' || user.role === 'MD') {
    perms.push(
      'Executive Administrator: Full access across the entire portal. Authorized to oversee all departments, employees, assign leadership / OM / Sub-OM / Co-Leader / Support Agent roles, manage company projects, oversee all tasks and approvals, view audit activity logs, post org-wide announcements, review company performance, and manage system settings.',
    );
  } else if (user.role === 'LEADER') {
    perms.push(
      'Department Leader: Authorized to lead the department, manage team members, create, assign, and approve or reject department tasks, create and manage department projects, conduct quarterly performance reviews for team members, view department attendance, monitor team leave requests, and publish department announcements.',
    );
  } else {
    perms.push(
      'Team Member: Authorized to view personal dashboard, work on assigned tasks, submit tasks with deliverables for leader approval, collaborate on assigned projects and project tasks, submit leave requests, check in/out for attendance, attend meetings, view performance reviews, chat with colleagues in team and direct message channels, and earn points on the leaderboard.',
    );
  }

  // Stacking Roles / Badges
  if (user.isOM) {
    perms.push(
      'Operations Manager (OM): Full operations authority. Can review, approve, or reject employee leave requests, view company-wide reports and analytics, send broadcast notifications and bulk emails, create and schedule company meetings, manage certificates, and handle support tickets in the Support Dashboard.',
    );
  } else if (user.isSubOM) {
    perms.push(
      'Sub-OM: Appointed operations oversight. Authorized for reports, broadcast notifications, bulk emails, meetings, and support tickets (leave approvals reserved for OM).',
    );
  }

  if (user.isSupportAgent) {
    perms.push(
      'Support Agent: Dedicated support queue operator. Authorized to claim, chat, and resolve user tickets and live chats in the Support Dashboard.',
    );
  }

  if (user.isCoLeader) {
    perms.push(
      'Co-Leader: Department task management authority. Authorized to assign tasks, update task statuses, and approve or reject completed tasks submitted by department colleagues.',
    );
  }

  return perms;
}

export async function buildUserContext(userId: string): Promise<string> {
  return cached(`support:aictx:${userId}`, CONTEXT_TTL_MS, () => compute(userId));
}

async function compute(userId: string): Promise<string> {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const yearStart = new Date(now.getFullYear(), 0, 1);

  // 1. Fetch user profile first to guide subsequent scoped queries
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isOM: true,
      isSubOM: true,
      isSupportAgent: true,
      isCoLeader: true,
      departmentId: true,
      regId: true,
      batchStart: true,
      batchEnd: true,
      createdAt: true,
      department: { select: { id: true, name: true, description: true } },
      leader: { select: { id: true, name: true, email: true, role: true } },
    },
  });

  if (!user) return '';

  const isLeaderOrExec =
    user.role === 'CEO' || user.role === 'MD' || user.role === 'LEADER' || user.isCoLeader;

  const projectWhere: any = { status: { not: 'ARCHIVED' } };
  if (user.role !== 'CEO' && user.role !== 'MD') {
    projectWhere.OR = [
      { leaderId: userId },
      { createdById: userId },
      { members: { some: { userId } } },
    ];
  }

  // 2. Parallel queries for team, tasks, projects, attendance, leaves, meetings, and announcements
  const [
    openTasks,
    openTaskTotal,
    overdueTotal,
    completedTaskTotal,
    pendingApprovals,
    departmentMembers,
    ledMembers,
    allDepartments,
    userProjects,
    projectTasks,
    attendance,
    pendingLeave,
    approvedLeave,
    teamPendingLeavesCount,
    review,
    invites,
    ranks,
    announcements,
  ] = await Promise.all([
    // Open assigned tasks
    prisma.task.findMany({
      where: { assigneeId: userId, status: { notIn: ['DONE', 'CANCELLED'] } },
      select: { title: true, status: true, priority: true, dueDate: true },
      orderBy: { dueDate: 'asc' },
      take: MAX_TASKS,
    }),

    // Open task count
    prisma.task.count({
      where: { assigneeId: userId, status: { notIn: ['DONE', 'CANCELLED'] } },
    }),

    // Overdue count
    prisma.task.count({
      where: {
        assigneeId: userId,
        status: { notIn: ['DONE', 'CANCELLED'] },
        dueDate: { lt: now },
      },
    }),

    // Completed task count
    prisma.task.count({
      where: { assigneeId: userId, status: 'DONE' },
    }),

    // Tasks awaiting approval (if leader, co-leader, or exec)
    isLeaderOrExec
      ? prisma.task.findMany({
          where: {
            status: 'PENDING_APPROVAL',
            ...(user.departmentId ? { departmentId: user.departmentId } : {}),
          },
          select: {
            title: true,
            priority: true,
            submittedAt: true,
            assignee: { select: { name: true } },
          },
          orderBy: { submittedAt: 'desc' },
          take: 8,
        })
      : Promise.resolve([]),

    // Department colleagues & team members
    user.departmentId
      ? prisma.user.findMany({
          where: { departmentId: user.departmentId, isActive: true, deletedAt: null },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            isOM: true,
            isSubOM: true,
            isSupportAgent: true,
            isCoLeader: true,
          },
          orderBy: [{ role: 'asc' }, { name: 'asc' }],
          take: 50,
        })
      : Promise.resolve([]),

    // Members explicitly led by this user
    user.role === 'LEADER'
      ? prisma.user.findMany({
          where: { leaderId: userId, isActive: true, deletedAt: null },
          select: { id: true, name: true, email: true, role: true },
          orderBy: { name: 'asc' },
          take: 50,
        })
      : Promise.resolve([]),

    // Org-wide departments overview for CEO, MD, and OM
    user.role === 'CEO' || user.role === 'MD' || user.isOM
      ? prisma.department.findMany({
          select: {
            id: true,
            name: true,
            _count: { select: { members: true } },
            members: {
              where: { role: 'LEADER', isActive: true, deletedAt: null },
              select: { name: true },
              take: 2,
            },
          },
          orderBy: { name: 'asc' },
        })
      : Promise.resolve([]),

    // Projects where user is leader, creator, or member
    prisma.project.findMany({
      where: projectWhere,
      select: {
        id: true,
        title: true,
        status: true,
        progress: true,
        deadline: true,
        leader: { select: { name: true } },
        members: {
          select: { user: { select: { name: true } } },
          take: 6,
        },
      },
      orderBy: { updatedAt: 'desc' },
      take: MAX_PROJECTS,
    }),

    // Project tasks assigned to user
    prisma.projectTask.findMany({
      where: { assigneeId: userId, status: { not: 'DONE' } },
      select: {
        title: true,
        status: true,
        priority: true,
        dueDate: true,
        project: { select: { title: true } },
      },
      orderBy: { dueDate: 'asc' },
      take: 8,
    }),

    // Attendance
    prisma.attendance.groupBy({
      by: ['status'],
      where: { userId, date: { gte: monthStart } },
      _count: { _all: true },
    }),

    // Pending leave
    prisma.leaveRequest.findMany({
      where: { userId, status: 'PENDING' },
      select: { type: true, startDate: true, endDate: true, reason: true },
      orderBy: { startDate: 'asc' },
      take: MAX_LEAVE,
    }),

    // Approved leave
    prisma.leaveRequest.findMany({
      where: { userId, status: 'APPROVED', startDate: { gte: yearStart } },
      select: { startDate: true, endDate: true },
    }),

    // Pending team leave count (for OM, CEO, Leader)
    user.isOM || user.role === 'CEO' || user.role === 'LEADER'
      ? prisma.leaveRequest.count({
          where: {
            status: 'PENDING',
            NOT: { userId },
            ...(user.role === 'LEADER' && user.departmentId
              ? { user: { departmentId: user.departmentId } }
              : {}),
          },
        })
      : Promise.resolve(0),

    // Review
    prisma.review.findFirst({
      where: { revieweeId: userId, status: 'COMPLETED' },
      select: { period: true, score: true, comments: true },
      orderBy: { createdAt: 'desc' },
    }),

    // Meetings
    prisma.meetingInvitee.findMany({
      where: { userId, meeting: { scheduledAt: { gte: now } } },
      select: { meeting: { select: { title: true, scheduledAt: true, meetUrl: true } } },
      orderBy: { meeting: { scheduledAt: 'asc' } },
      take: MAX_MEETINGS,
    }),

    // Leaderboard ranks
    aggregateRanks(),

    // Recent announcements
    prisma.announcement.findMany({
      where: {
        OR: [
          { departmentId: null },
          ...(user.departmentId ? [{ departmentId: user.departmentId }] : []),
        ],
      },
      select: {
        title: true,
        createdAt: true,
        author: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: MAX_ANNOUNCEMENTS,
    }),
  ]);

  const lines: string[] = [];
  lines.push(`Today's date: ${isoDate(now)}`);

  // ── User Identity & Role ───────────────────────────────────
  const badges: string[] = [];
  if (user.isOM) badges.push('Operations Manager (OM)');
  if (user.isSubOM) badges.push('Sub-OM');
  if (user.isCoLeader) badges.push('Co-Leader');
  if (user.isSupportAgent) badges.push('Support Agent');

  lines.push('\n--- USER IDENTITY & ROLE ---');
  lines.push(`Name: ${user.name}`);
  lines.push(`Email: ${user.email}`);
  lines.push(`Role: ${user.role}${badges.length ? ` (${badges.join(', ')})` : ''}`);
  if (user.department) {
    lines.push(`Department: ${user.department.name}${user.department.description ? ` (${user.department.description})` : ''}`);
  } else {
    lines.push('Department: None assigned');
  }
  if (user.regId) lines.push(`Registration ID: ${user.regId}`);
  if (user.batchStart || user.batchEnd) {
    lines.push(`Batch: ${isoDate(user.batchStart)} to ${isoDate(user.batchEnd)}`);
  }
  if (user.leader) {
    lines.push(`Direct Leader / Supervisor: ${user.leader.name} (${user.leader.email})`);
  }

  // ── Authorized Portal Permissions ─────────────────────────
  lines.push('\n--- AUTHORIZED PERMISSIONS & CAPABILITIES ---');
  const perms = getUserPermissions(user);
  for (const p of perms) {
    lines.push(`- ${p}`);
  }

  // ── Team Members & Department ─────────────────────────────
  lines.push('\n--- TEAM MEMBERS & DEPARTMENT ---');
  if (departmentMembers.length > 0) {
    const leaders = departmentMembers.filter((m) => m.role === 'LEADER');
    const coLeaders = departmentMembers.filter((m) => m.isCoLeader);
    const colleagues = departmentMembers.filter((m) => m.id !== userId);

    lines.push(`Department "${user.department?.name}" has ${departmentMembers.length} active member(s):`);
    if (leaders.length > 0) {
      lines.push(`- Department Leader(s): ${leaders.map((l) => `${l.name} (${l.email})`).join(', ')}`);
    }
    if (coLeaders.length > 0) {
      lines.push(`- Co-Leader(s): ${coLeaders.map((c) => `${c.name} (${c.email})`).join(', ')}`);
    }

    if (colleagues.length > 0) {
      lines.push(`- Colleagues / Team Members in this department:`);
      for (const m of colleagues.slice(0, 25)) {
        const title = m.role === 'LEADER' ? 'Leader' : m.isCoLeader ? 'Co-Leader' : m.role;
        lines.push(`  * ${m.name} (${title}, ${m.email})`);
      }
      if (colleagues.length > 25) {
        lines.push(`  * ...and ${colleagues.length - 25} other department member(s).`);
      }
    } else {
      lines.push('- No other members in this department currently.');
    }
  } else if (user.department) {
    lines.push(`No other active members found in department "${user.department.name}".`);
  } else {
    lines.push('User is not assigned to a department.');
  }

  if (ledMembers.length > 0) {
    lines.push(`\nDirectly Led Members (${ledMembers.length}):`);
    for (const m of ledMembers.slice(0, 15)) {
      lines.push(`- ${m.name} (${m.role}, ${m.email})`);
    }
  }

  if (allDepartments.length > 0) {
    lines.push('\nCompany Departments Overview:');
    for (const d of allDepartments) {
      const leaderNames = d.members.map((m) => m.name).join(', ') || 'None assigned';
      lines.push(`- ${d.name}: ${d._count.members} member(s), Leader: ${leaderNames}`);
    }
  }

  // ── Projects ──────────────────────────────────────────────
  lines.push('\n--- PROJECTS ---');
  if (userProjects.length > 0) {
    lines.push(`Active / Relevant Projects (${userProjects.length}):`);
    for (const p of userProjects) {
      const membersList = p.members.map((m) => m.user.name).join(', ') || 'No members';
      lines.push(
        `- "${p.title}" — Status: ${titleCase(p.status)}, Progress: ${Math.round(p.progress)}%, ` +
          `Leader: ${p.leader.name}, Deadline: ${isoDate(p.deadline)}, Members: ${membersList}`,
      );
    }
  } else {
    lines.push('No active projects currently.');
  }

  if (projectTasks.length > 0) {
    lines.push(`\nAssigned Project Tasks (${projectTasks.length}):`);
    for (const pt of projectTasks) {
      lines.push(
        `- "${pt.title}" in project "${pt.project.title}" — status ${titleCase(pt.status.replace(/_/g, ' '))}, ` +
          `priority ${titleCase(pt.priority)}, due ${isoDate(pt.dueDate)}`,
      );
    }
  }

  // ── General Tasks ─────────────────────────────────────────
  lines.push('\n--- GENERAL TASKS ---');
  lines.push(
    `Assigned tasks: ${openTaskTotal} open (${overdueTotal} overdue), ${completedTaskTotal} completed.`,
  );
  if (openTasks.length > 0) {
    lines.push(
      openTaskTotal > openTasks.length
        ? `Top ${openTasks.length} open tasks sorted by nearest due date:`
        : 'Open tasks list:',
    );
    for (const t of openTasks) {
      const late = t.dueDate && t.dueDate < now ? ' [OVERDUE]' : '';
      lines.push(
        `- "${t.title}" — status ${titleCase(t.status.replace(/_/g, ' '))}, ` +
          `priority ${PRIORITY_WORDS[t.priority] ?? 'Low'}, due ${isoDate(t.dueDate)}${late}`,
      );
    }
  }

  if (pendingApprovals.length > 0) {
    lines.push(`\nTasks submitted by team members awaiting approval (${pendingApprovals.length}):`);
    for (const pa of pendingApprovals) {
      const submitter = pa.assignee ? pa.assignee.name : 'Unknown';
      lines.push(
        `- "${pa.title}" submitted by ${submitter} (priority ${PRIORITY_WORDS[pa.priority] ?? 'Low'}, submitted ${isoDate(pa.submittedAt)})`,
      );
    }
  }

  // ── Attendance ────────────────────────────────────────────
  lines.push('\n--- ATTENDANCE ---');
  if (attendance.length === 0) {
    lines.push('Attendance this month: no records.');
  } else {
    const parts = attendance.map((a) => `${titleCase(a.status.replace(/_/g, ' '))}: ${a._count._all}`);
    lines.push(`Attendance this month: ${parts.join(', ')}.`);
  }

  // ── Leave ─────────────────────────────────────────────────
  lines.push('\n--- LEAVE ---');
  const approvedDays = approvedLeave.reduce((sum, l) => {
    const days = Math.round((l.endDate.getTime() - l.startDate.getTime()) / 86_400_000) + 1;
    return sum + Math.max(days, 1);
  }, 0);
  lines.push(`Approved leave taken this year: ${approvedDays} day(s).`);
  if (pendingLeave.length > 0) {
    lines.push(`Pending leave requests (${pendingLeave.length}):`);
    for (const l of pendingLeave) {
      lines.push(
        `- ${titleCase(l.type)} from ${isoDate(l.startDate)} to ${isoDate(l.endDate)}${l.reason ? ` (Reason: "${l.reason}")` : ''}`,
      );
    }
  } else {
    lines.push('No pending personal leave requests.');
  }
  if (teamPendingLeavesCount > 0) {
    lines.push(`Team leave requests awaiting review/approval: ${teamPendingLeavesCount}.`);
  }

  // ── Review ────────────────────────────────────────────────
  lines.push('\n--- PERFORMANCE REVIEW ---');
  if (review) {
    lines.push(
      `Most recent completed review: ${review.period}` +
        `${review.score != null ? `, score ${review.score.toFixed(1)} out of 5` : ', no score recorded'}` +
        `${review.comments ? `, note: "${review.comments}"` : ''}.`,
    );
  } else {
    lines.push('No completed performance review yet.');
  }

  // ── Meetings ──────────────────────────────────────────────
  lines.push('\n--- MEETINGS ---');
  if (invites.length > 0) {
    lines.push(`Upcoming meetings (${invites.length}):`);
    for (const i of invites) {
      lines.push(
        `- "${i.meeting.title}" on ${i.meeting.scheduledAt.toISOString().slice(0, 16).replace('T', ' ')} UTC` +
          `${i.meeting.meetUrl ? ' (has a meeting link)' : ''}`,
      );
    }
  } else {
    lines.push('No upcoming meetings.');
  }

  // ── Leaderboard ───────────────────────────────────────────
  lines.push('\n--- LEADERBOARD ---');
  const mine = ranks.find((r) => r.userId === userId);
  if (mine) {
    lines.push(`Rank ${mine.rank} of ${ranks.length}, ${mine.points} points.`);
  } else {
    lines.push('Not ranked yet (no points earned).');
  }

  // ── Announcements ─────────────────────────────────────────
  if (announcements.length > 0) {
    lines.push('\n--- RECENT ANNOUNCEMENTS ---');
    for (const an of announcements) {
      lines.push(`- "${an.title}" posted by ${an.author.name} on ${isoDate(an.createdAt)}`);
    }
  }

  return lines.join('\n');
}
