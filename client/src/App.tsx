import { Suspense, lazy, useEffect, useState, type ReactElement } from 'react';
import { Toaster } from 'react-hot-toast';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { ToastProvider } from './components/ui/Toast';
import ErrorBoundary from './components/ErrorBoundary';
import { RealtimeProvider } from './hooks/RealtimeProvider';
import { ChatProvider } from './context/SocketContext';
import { ThemeProvider } from './context/ThemeContext';
import { SidebarProvider } from './context/SidebarContext';
import AppLayout from './components/layout/AppLayout';
import CommandPalette from './components/layout/CommandPalette';
import BootScreen from './components/layout/BootScreen';
import { InstallPromptPopup } from './components/pwa/InstallApp';
import type { Role } from './types';
import VersionChecker from './components/layout/VersionChecker';
import PostIncidentNotice from './components/security/PostIncidentNotice';

// Auth pages stay static — they're the entry point, needed on first paint.
import LoginPage from './pages/auth/LoginPage';
import AcceptInvitePage from './pages/auth/AcceptInvitePage';
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage'));

// Every role's pages are lazy-loaded so a user only downloads the code for
// the routes they actually visit, instead of the whole app on first load.

// CEO Pages
const CeoDashboard = lazy(() => import('./pages/ceo/Dashboard'));
const CeoDepartments = lazy(() => import('./pages/ceo/CeoDepartments'));
const CeoDepartmentDetail = lazy(() => import('./pages/ceo/CeoDepartmentDetail'));
const CeoPeople = lazy(() => import('./pages/ceo/CeoPeople'));
const CeoProjects = lazy(() => import('./pages/ceo/CeoProjects'));
const CeoProjectDetail = lazy(() => import('./pages/ceo/CeoProjectDetail'));
const CeoTasks = lazy(() => import('./pages/ceo/CeoTasks'));
const CeoTaskDetail = lazy(() => import('./pages/ceo/CeoTaskDetail'));
const CeoTaskCreate = lazy(() => import('./pages/ceo/CeoTaskCreate'));

const CeoAnnouncementCreate = lazy(() => import('./pages/ceo/CeoAnnouncementCreate'));
const CeoReviews = lazy(() => import('./pages/ceo/CeoReviews'));
const CeoReviewDetail = lazy(() => import('./pages/ceo/CeoReviewDetail'));
const CeoChat = lazy(() => import('./pages/ceo/CeoChatPage'));
const CeoSettings = lazy(() => import('./pages/ceo/CeoSettings'));
const CeoLeavePage = lazy(() => import('./pages/ceo/CeoLeavePage'));
const CeoActivityLog = lazy(() => import('./pages/ceo/CeoActivityLog'));
const CeoSupport = lazy(() => import('./pages/ceo/CeoSupport'));

// Leader Pages
const LeaderDashboard = lazy(() => import('./pages/leader/LeaderDashboard'));
const LeaderTeam = lazy(() => import('./pages/leader/LeaderTeam'));
const LeaderTaskList = lazy(() => import('./pages/leader/LeaderTaskList'));
const LeaderTaskDetail = lazy(() => import('./pages/leader/LeaderTaskDetail'));
const LeaderMemberDetail = lazy(() => import('./pages/leader/LeaderMemberDetail'));
const LeaderTaskCreate = lazy(() => import('./pages/leader/LeaderTaskCreate'));
const LeaderAnnouncementCreate = lazy(() => import('./pages/leader/LeaderAnnouncementCreate'));
const LeaderReviewsOverview = lazy(() => import('./pages/leader/LeaderReviewsOverview'));
const LeaderReviewCreate = lazy(() => import('./pages/leader/LeaderReviewCreate'));
const LeaderChatPage = lazy(() => import('./pages/leader/LeaderChatPage'));
const LeaderLeavePage = lazy(() => import('./pages/leader/LeaderLeavePage'));
const LeaderTeamLeaveHistory = lazy(() => import('./pages/leader/LeaderTeamLeaveHistory'));
const LeaderProjects = lazy(() => import('./pages/leader/LeaderProjects'));
const LeaderProjectDetail = lazy(() => import('./pages/leader/LeaderProjectDetail'));

// Team Pages
const TeamDashboard = lazy(() => import('./pages/team/Dashboard'));
const TeamTaskList = lazy(() => import('./pages/team/TaskList'));
const TeamTaskDetail = lazy(() => import('./pages/team/TaskDetail'));
const AnnouncementsList = lazy(() => import('./pages/team/AnnouncementsList'));
const AnnouncementDetail = lazy(() => import('./pages/team/AnnouncementDetail'));
const Reviews = lazy(() => import('./pages/team/Reviews'));
const TeamChatPage = lazy(() => import('./pages/team/ChatPage'));
const TeamProfile = lazy(() => import('./pages/team/TeamProfile'));
const TeamLeavePage = lazy(() => import('./pages/team/TeamLeavePage'));
const TeamProjects = lazy(() => import('./pages/team/TeamProjects'));
const TeamProjectDetail = lazy(() => import('./pages/team/TeamProjectDetail'));
const ProjectTaskDetailPage = lazy(() => import('./pages/team/ProjectTaskDetailPage'));
const MalakandExpo = lazy(() => import('./pages/expo/MalakandExpo'));

// Creative Studio — accessible by all roles
const CreativeStudio = lazy(() => import('./pages/creative/CreativeStudio'));

// Shared / Cross-role Pages
const MyMeetings = lazy(() => import('./pages/meetings/MyMeetings'));
const NotificationsPage = lazy(() => import('./pages/notifications/NotificationsPage'));
const Leaderboard = lazy(() => import('./pages/Leaderboard'));
const WikiPage = lazy(() => import('./pages/wiki/WikiPage'));
const WikiArticle = lazy(() => import('./pages/wiki/WikiArticle'));
const WikiEditor = lazy(() => import('./pages/wiki/WikiEditor'));
const ServiceRequestsPage = lazy(() => import('./pages/requests/ServiceRequestsPage'));

// OM Pages
const OmDashboard = lazy(() => import('./pages/om/OmDashboard'));
const OmReports = lazy(() => import('./pages/om/OmReports'));
const OmLeave = lazy(() => import('./pages/om/OmLeave'));
const OmNotifications = lazy(() => import('./pages/om/OmNotifications'));
const OmEmail = lazy(() => import('./pages/om/OmEmail'));
const OmMeetings = lazy(() => import('./pages/om/OmMeetings'));
const OmTasks = lazy(() => import('./pages/om/OmTasks'));
const OmProjects = lazy(() => import('./pages/om/OmProjects'));
const OmCertificates = lazy(() => import('./pages/om/OmCertificates'));

// Support Dashboard — OM / Sub-OM only. The floating widget that feeds it is
// mounted by AppLayout and is available to every role.
const SupportDashboard = lazy(() => import('./pages/support/SupportDashboard'));

// Creative Studio is unfinished and hidden from the team for now. One flag
// gates both the route and the sidebar entry so they can't drift apart.
export const CREATIVE_STUDIO_ENABLED = false;

// ── Query client ────────────────────────────────────────────
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Don't retry failed queries — the second attempt just doubles the
      // perceived latency on real errors.
      retry: 0,
      // Serve cached data instantly; refresh in the background.
      staleTime: 5 * 60_000,
      gcTime: 30 * 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      // Show the last-known data while the new query runs so paginated /
      // filtered lists never flash a skeleton on refetch.
      placeholderData: (prev: unknown) => prev,
    },
    mutations: {
      retry: 0,
    },
  },
});

// ── Route guard ─────────────────────────────────────────────
function RequireAuth({ children, roles }: { children: ReactElement; roles?: Role[] }) {
  const { user, isLoading } = useAuth();

  if (isLoading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    // OM and Sub-OM both carry Announcements in their Operations menu, which
    // lives under the CEO scope.
    const isAnnouncementPath = window.location.pathname.startsWith('/ceo/announcements');
    if (!((user.isOM || user.isSubOM) && isAnnouncementPath)) {
      return <Navigate to="/login" replace />;
    }
  }

  return children;
}

// Role → home route
function RoleRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  const home: Record<Role, string> = {
    CEO:     '/ceo/dashboard',
    MD:      '/ceo/dashboard',
    LEADER:  '/leader/dashboard',
    TEAM:    '/team/dashboard',
  };
  return <Navigate to={home[user.role]} replace />;
}

// OM guard — redirects non-OM users back to their role home
const ROLE_HOME: Record<Role, string> = {
  CEO: '/ceo/dashboard', MD: '/ceo/dashboard',
  LEADER: '/leader/dashboard', TEAM: '/team/dashboard',
};

/** Full OM only — for the parts of Operations a Sub-OM must not reach. */
function RequireOM({ children }: { children: ReactElement }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.isOM) return <Navigate to={ROLE_HOME[user.role]} replace />;
  return children;
}

/** OM or Sub-OM — the shared Operations section. */
function RequireOperations({ children }: { children: ReactElement }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.isOM && !user.isSubOM && user.role !== 'CEO' && user.role !== 'MD') return <Navigate to={ROLE_HOME[user.role]} replace />;
  return children;
}

/**
 * Support queue access: OM, Sub-OM, or a CEO-appointed Support Agent.
 *
 * Separate from RequireOperations on purpose. A Support Agent must reach
 * /support-dashboard and nothing else in Operations, so the two guards stay
 * distinct rather than one being a superset of the other.
 */
function RequireSupportAgent({ children }: { children: ReactElement }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.isOM && !user.isSubOM && !user.isSupportAgent) {
    return <Navigate to={ROLE_HOME[user.role]} replace />;
  }
  return children;
}

/**
 * Full LEADER role, or a Co-Leader (a TEAM member granted task-only leader
 * powers within their own department). Scoped to the Leader task routes only
 * — team management, reviews, projects, and leave stay LEADER-only.
 */
function RequireLeaderOrCoLeader({ children }: { children: ReactElement }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'LEADER' && !user.isCoLeader) {
    return <Navigate to={ROLE_HOME[user.role]} replace />;
  }
  return children;
}

// OM redirects
function OmDashboardRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  const home: Record<Role, string> = {
    CEO: '/ceo/dashboard',
    MD: '/ceo/dashboard',
    LEADER: '/leader/dashboard',
    TEAM: '/team/dashboard',
  };
  return <Navigate to={home[user.role]} replace />;
}

function OmChatRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  const chatPaths: Record<Role, string> = {
    CEO: '/ceo/chat',
    MD: '/ceo/chat',
    LEADER: '/leader/chat',
    TEAM: '/team/chat',
  };
  return <Navigate to={chatPaths[user.role]} replace />;
}

// ── Page loading fallback ────────────────────────────────────
function PageLoader() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', color: 'var(--text-muted)' }}>
      Loading…
    </div>
  );
}

// ── Boot overlay ─────────────────────────────────────────────
// Renders the animated onboarding screen while the auth gate resolves. Held
// for a minimum ~1.4s so the animation reads even when profile sync is fast;
// AnimatePresence cross-fades it out once it unmounts.
function BootOverlay() {
  const { isLoading } = useAuth();
  const [minElapsed, setMinElapsed] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setMinElapsed(true), 1400);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <AnimatePresence>
      {isLoading || !minElapsed ? <BootScreen /> : null}
    </AnimatePresence>
  );
}

// ── App ──────────────────────────────────────────────────────
export default function App() {
  // The theme is applied pre-paint by the inline boot script in index.html;
  // ThemeProvider keeps it in sync from here.
  return (
    <ThemeProvider>
    <SidebarProvider>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <ErrorBoundary>
          <AuthProvider>
            <ChatProvider>
            <RealtimeProvider>
              <VersionChecker />
              <PostIncidentNotice />
              <BrowserRouter>
                <Toaster
                  position="bottom-right"
                  containerClassName="gfix-toast-container"
                  toastOptions={{
                    className: 'gfix-toast',
                    duration: 3500,
                    success: { className: 'gfix-toast gfix-toast-success' },
                    error:   { className: 'gfix-toast gfix-toast-error', duration: 5000 },
                    style: {
                      background: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border)',
                      fontFamily: 'var(--font-sans)',
                      fontSize: '13px',
                    },
                  }}
                />
                <Suspense fallback={<PageLoader />}>
                  <CommandPalette />
                  <InstallPromptPopup />
                  <Routes>
              {/* Public — no app chrome */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/accept-invite/:token" element={<AcceptInvitePage />} />
              <Route path="/forgot-password" element={<Suspense fallback={<PageLoader />}><ForgotPasswordPage /></Suspense>} />
              <Route path="/reset-password" element={<Suspense fallback={<PageLoader />}><ResetPasswordPage /></Suspense>} />

              {/* Pure redirects, kept outside the layout so they don't paint a
                  frame of empty chrome on the way through. */}
              <Route path="/" element={<RequireAuth><RoleRedirect /></RequireAuth>} />
              <Route path="/malakand-expo" element={<RequireAuth><MalakandExpo /></RequireAuth>} />
              <Route path="/ceo" element={<Navigate to="/ceo/dashboard" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />

              {/* Everything below renders inside the persistent shell: Sidebar
                  and Topbar mount once and survive navigation. */}
              <Route element={<AppLayout />}>
              <Route path="/ceo/dashboard" element={

                <RequireAuth roles={['CEO', 'MD']}><CeoDashboard /></RequireAuth>
              } />
              <Route path="/ceo/departments" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoDepartments /></RequireAuth>
              } />
              <Route path="/ceo/departments/:id" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoDepartmentDetail /></RequireAuth>
              } />
              <Route path="/ceo/people" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoPeople /></RequireAuth>
              } />
              <Route path="/ceo/projects" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoProjects /></RequireAuth>
              } />
              <Route path="/ceo/projects/:id" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoProjectDetail /></RequireAuth>
              } />
              <Route path="/ceo/projects/:projectId/tasks/:taskId" element={
                <RequireAuth roles={['CEO', 'MD']}><ProjectTaskDetailPage /></RequireAuth>
              } />
              <Route path="/ceo/tasks" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoTasks /></RequireAuth>
              } />
              <Route path="/ceo/tasks/new" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoTaskCreate /></RequireAuth>
              } />
              <Route path="/ceo/tasks/:id" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoTaskDetail /></RequireAuth>
              } />


              <Route path="/ceo/leave" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoLeavePage /></RequireAuth>
              } />
              <Route path="/ceo/activity" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoActivityLog /></RequireAuth>
              } />
              {/* Aggregate support reporting. The queue itself stays at
                  /support-dashboard, which is ops only. */}
              <Route path="/ceo/support" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoSupport /></RequireAuth>
              } />
              <Route path="/ceo/announcements" element={
                <RequireAuth roles={['CEO', 'MD']}><AnnouncementsList /></RequireAuth>
              } />
              <Route path="/ceo/announcements/new" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoAnnouncementCreate /></RequireAuth>
              } />
              <Route path="/ceo/announcements/:id" element={
                <RequireAuth roles={['CEO', 'MD']}><AnnouncementDetail /></RequireAuth>
              } />
              <Route path="/ceo/reviews" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoReviews /></RequireAuth>
              } />
              <Route path="/ceo/reviews/:id" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoReviewDetail /></RequireAuth>
              } />
              <Route path="/ceo/chat" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoChat /></RequireAuth>
              } />
              <Route path="/ceo/chat/:channelId" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoChat /></RequireAuth>
              } />
              <Route path="/ceo/settings" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoSettings /></RequireAuth>
              } />
              {/* More CEO routes added per page sprint */}

              {/* ── Leader panel ── */}
              <Route path="/leader/dashboard" element={
                <RequireAuth roles={['LEADER']}><LeaderDashboard /></RequireAuth>
              } />
              <Route path="/leader/team" element={
                <RequireAuth roles={['LEADER']}><LeaderTeam /></RequireAuth>
              } />
              <Route path="/leader/team/:userId" element={
                <RequireAuth roles={['LEADER']}><LeaderMemberDetail /></RequireAuth>
              } />
              <Route path="/leader/tasks" element={
                <RequireLeaderOrCoLeader><LeaderTaskList /></RequireLeaderOrCoLeader>
              } />
              <Route path="/leader/tasks/new" element={
                <RequireLeaderOrCoLeader><LeaderTaskCreate /></RequireLeaderOrCoLeader>
              } />
              <Route path="/leader/tasks/:id" element={
                <RequireLeaderOrCoLeader><LeaderTaskDetail /></RequireLeaderOrCoLeader>
              } />

              <Route path="/leader/leave" element={
                <RequireAuth roles={['LEADER']}><LeaderLeavePage /></RequireAuth>
              } />
              <Route path="/leader/leave/history" element={
                <RequireAuth roles={['LEADER']}><LeaderTeamLeaveHistory /></RequireAuth>
              } />
              <Route path="/leader/reviews" element={
                <RequireAuth roles={['LEADER']}><LeaderReviewsOverview /></RequireAuth>
              } />
              <Route path="/leader/reviews/new" element={
                <RequireAuth roles={['LEADER']}><LeaderReviewCreate /></RequireAuth>
              } />
              <Route path="/leader/chat" element={
                <RequireAuth roles={['LEADER']}><LeaderChatPage /></RequireAuth>
              } />
              <Route path="/leader/chat/:channelId" element={
                <RequireAuth roles={['LEADER']}><LeaderChatPage /></RequireAuth>
              } />
              <Route path="/leader/announcements" element={
                <RequireAuth roles={['LEADER']}><AnnouncementsList /></RequireAuth>
              } />
              <Route path="/leader/announcements/new" element={
                <RequireAuth roles={['LEADER']}><LeaderAnnouncementCreate /></RequireAuth>
              } />
              <Route path="/leader/announcements/:id" element={
                <RequireAuth roles={['LEADER']}><AnnouncementDetail /></RequireAuth>
              } />
              <Route path="/leader/projects" element={
                <RequireAuth roles={['LEADER']}><LeaderProjects /></RequireAuth>
              } />
              <Route path="/leader/projects/:id" element={
                <RequireAuth roles={['LEADER']}><LeaderProjectDetail /></RequireAuth>
              } />
              <Route path="/leader/projects/:projectId/tasks/:taskId" element={
                <RequireAuth roles={['LEADER']}><ProjectTaskDetailPage /></RequireAuth>
              } />
              {/* More Leader routes added per page sprint */}

              {/* ── Team panel ── */}
              <Route path="/team/dashboard" element={
                <RequireAuth roles={['TEAM']}><TeamDashboard /></RequireAuth>
              } />
              <Route path="/team/tasks" element={
                <RequireAuth roles={['TEAM']}><TeamTaskList /></RequireAuth>
              } />
              <Route path="/team/tasks/:id" element={
                <RequireAuth roles={['TEAM']}><TeamTaskDetail /></RequireAuth>
              } />

              <Route path="/team/leave" element={
                <RequireAuth roles={['TEAM']}><TeamLeavePage /></RequireAuth>
              } />
              <Route path="/team/announcements" element={
                <RequireAuth roles={['TEAM']}><AnnouncementsList /></RequireAuth>
              } />
              <Route path="/team/announcements/:id" element={
                <RequireAuth roles={['TEAM']}><AnnouncementDetail /></RequireAuth>
              } />
              <Route path="/team/reviews" element={
                <RequireAuth roles={['TEAM']}><Reviews /></RequireAuth>
              } />
              <Route path="/team/chat" element={
                <RequireAuth roles={['TEAM']}><TeamChatPage /></RequireAuth>
              } />
              <Route path="/team/chat/:channelId" element={
                <RequireAuth roles={['TEAM']}><TeamChatPage /></RequireAuth>
              } />
              <Route path="/team/profile" element={
                <RequireAuth><TeamProfile /></RequireAuth>
              } />
              <Route path="/team/projects" element={
                <RequireAuth roles={['TEAM', 'LEADER']}><TeamProjects /></RequireAuth>
              } />
              <Route path="/team/projects/:id" element={
                <RequireAuth roles={['TEAM', 'LEADER']}><TeamProjectDetail /></RequireAuth>
              } />
              <Route path="/team/projects/:projectId/tasks/:taskId" element={
                <RequireAuth roles={['TEAM', 'LEADER']}><ProjectTaskDetailPage /></RequireAuth>
              } />
              {/* More Team routes added per page sprint */}

              {/* Creative Studio — all authenticated roles */}
              <Route path="/creative/studio" element={
                <RequireAuth><CreativeStudio /></RequireAuth>
              } />

              {/* Shared */}
              <Route path="/leaderboard" element={
                <RequireAuth roles={['CEO', 'MD']}><Leaderboard /></RequireAuth>
              } />
              <Route path="/notifications" element={
                <RequireAuth><NotificationsPage /></RequireAuth>
              } />
              <Route path="/meetings" element={
                <RequireAuth><MyMeetings /></RequireAuth>
              } />
              <Route path="/service-requests" element={
                <RequireAuth><ServiceRequestsPage /></RequireAuth>
              } />

              {/* Knowledge Base / Wiki — accessible to all authenticated roles */}
              <Route path="/wiki" element={
                <RequireAuth><WikiPage /></RequireAuth>
              } />
              <Route path="/wiki/new" element={
                <RequireAuth><WikiEditor /></RequireAuth>
              } />
              <Route path="/wiki/:id/edit" element={
                <RequireAuth><WikiEditor /></RequireAuth>
              } />
              <Route path="/wiki/:slug" element={
                <RequireAuth><WikiArticle /></RequireAuth>
              } />

              {/* ── Operations Manager panel ── */}
              <Route path="/om/dashboard" element={
                <RequireOperations><OmDashboard /></RequireOperations>
              } />
              <Route path="/om/chat" element={
                <RequireOperations><OmChatRedirect /></RequireOperations>
              } />
              <Route path="/om/reports" element={
                <RequireOperations><OmReports /></RequireOperations>
              } />
              <Route path="/om/leave" element={
                <RequireOM><OmLeave /></RequireOM>
              } />
              <Route path="/om/notifications" element={
                <RequireOperations><OmNotifications /></RequireOperations>
              } />
              <Route path="/om/email" element={
                <RequireOperations><OmEmail /></RequireOperations>
              } />
              <Route path="/om/meetings" element={
                <RequireOperations><OmMeetings /></RequireOperations>
              } />
              <Route path="/om/tasks" element={
                <RequireOperations><OmTasks /></RequireOperations>
              } />
              <Route path="/om/projects" element={
                <RequireOperations><OmProjects /></RequireOperations>
              } />
              <Route path="/om/certificates" element={
                <RequireOperations><OmCertificates /></RequireOperations>
              } />
              <Route path="/om/activity" element={
                <RequireOperations><CeoActivityLog /></RequireOperations>
              } />
              <Route path="/support-dashboard" element={
                <RequireSupportAgent><SupportDashboard /></RequireSupportAgent>
              } />
              </Route>
                  </Routes>
                </Suspense>
              </BrowserRouter>
              <BootOverlay />
            </RealtimeProvider>
            </ChatProvider>
          </AuthProvider>
        </ErrorBoundary>
      </ToastProvider>
    </QueryClientProvider>
    </SidebarProvider>
    </ThemeProvider>
  );
}
