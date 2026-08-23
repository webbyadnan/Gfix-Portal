// Warms lazy route chunks so navigation feels instant. Calling import() here
// loads the exact same chunk the App's lazy() will use (bundlers cache modules
// by path), so by the time the user clicks a link its code is already in memory.

type Loader = () => Promise<unknown>;

// Keyed by the sidebar link's `to` path. Anything not listed simply no-ops.
const loaders: Record<string, Loader> = {
  // CEO
  '/ceo/dashboard':     () => import('../pages/ceo/Dashboard'),
  '/ceo/people':        () => import('../pages/ceo/CeoPeople'),
  '/ceo/projects':      () => import('../pages/ceo/CeoProjects'),
  '/ceo/departments':   () => import('../pages/ceo/CeoDepartments'),
  '/ceo/tasks':         () => import('../pages/ceo/CeoTasks'),
  '/ceo/leave':         () => import('../pages/ceo/CeoLeavePage'),
  '/ceo/activity':      () => import('../pages/ceo/CeoActivityLog'),
  '/ceo/reviews':       () => import('../pages/ceo/CeoReviews'),
  '/ceo/chat':          () => import('../pages/ceo/CeoChatPage'),

  // Leader
  '/leader/dashboard':  () => import('../pages/leader/LeaderDashboard'),
  '/leader/team':       () => import('../pages/leader/LeaderTeam'),
  '/leader/projects':   () => import('../pages/leader/LeaderProjects'),
  '/leader/tasks':      () => import('../pages/leader/LeaderTaskList'),
  '/leader/reviews':    () => import('../pages/leader/LeaderReviewsOverview'),
  '/leader/chat':       () => import('../pages/leader/LeaderChatPage'),

  // Team
  '/team/dashboard':    () => import('../pages/team/Dashboard'),
  '/team/tasks':        () => import('../pages/team/TaskList'),
  '/team/projects':     () => import('../pages/team/TeamProjects'),
  '/team/reviews':      () => import('../pages/team/Reviews'),
  '/team/chat':         () => import('../pages/team/ChatPage'),
  '/team/profile':      () => import('../pages/team/TeamProfile'),
  '/team/leave':        () => import('../pages/team/TeamLeavePage'),

  // Shared
  '/meetings':          () => import('../pages/meetings/MyMeetings'),
  '/notifications':     () => import('../pages/notifications/NotificationsPage'),

  // OM
  '/om/dashboard':      () => import('../pages/om/OmDashboard'),
  '/om/reports':        () => import('../pages/om/OmReports'),
  '/om/leave':          () => import('../pages/om/OmLeave'),
  '/om/tasks':          () => import('../pages/om/OmTasks'),
  '/om/notifications':  () => import('../pages/om/OmNotifications'),
  '/om/email':          () => import('../pages/om/OmEmail'),
  '/om/meetings':       () => import('../pages/om/OmMeetings'),
  '/om/activity':       () => import('../pages/ceo/CeoActivityLog'),
};

// Announcements shares one component across roles.
const announcements: Loader = () => import('../pages/team/AnnouncementsList');

const warmed = new Set<string>();

export function prefetchPath(path: string): void {
  if (warmed.has(path)) return;
  warmed.add(path);
  const loader = path.endsWith('/announcements') ? announcements : loaders[path];
  // Swallow errors — a failed prefetch just means the click loads it normally.
  loader?.().catch(() => {});
}

// Warm a role's primary pages during idle time after first paint, so even the
// first navigation is instant.
export function prefetchRoleRoutes(paths: string[]): void {
  const run = () => paths.forEach(prefetchPath);
  const ric = (window as any).requestIdleCallback;
  if (typeof ric === 'function') ric(run, { timeout: 2500 });
  else setTimeout(run, 1200);
}
