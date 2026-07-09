import { lazy, Suspense, type ReactElement } from 'react';
import { Toaster } from 'react-hot-toast';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { ToastProvider } from './components/ui/Toast';
import ErrorBoundary from './components/ErrorBoundary';
import { RealtimeProvider } from './hooks/RealtimeProvider';
import CommandPalette from './components/layout/CommandPalette';
import type { Role } from './types';

// ── Lazy-load every page (code-split) ──────────────────────
const LoginPage        = lazy(() => import('./pages/auth/LoginPage'));
const AcceptInvitePage = lazy(() => import('./pages/auth/AcceptInvitePage'));

// CEO
const CeoDashboard     = lazy(() => import('./pages/ceo/Dashboard'));
const CeoDepartments   = lazy(() => import('./pages/ceo/CeoDepartments'));
const CeoDepartmentDetail = lazy(() => import('./pages/ceo/CeoDepartmentDetail'));
const CeoPeople        = lazy(() => import('./pages/ceo/CeoPeople'));
const CeoProjects      = lazy(() => import('./pages/ceo/CeoProjects'));
const CeoProjectDetail = lazy(() => import('./pages/ceo/CeoProjectDetail'));
const CeoTasks         = lazy(() => import('./pages/ceo/CeoTasks'));
const CeoTaskDetail    = lazy(() => import('./pages/ceo/CeoTaskDetail'));
const CeoAttendance    = lazy(() => import('./pages/ceo/CeoAttendance'));
const CeoAnnouncementCreate = lazy(() => import('./pages/ceo/CeoAnnouncementCreate'));
const CeoReviews       = lazy(() => import('./pages/ceo/CeoReviews'));
const CeoReviewDetail  = lazy(() => import('./pages/ceo/CeoReviewDetail'));
const CeoChat          = lazy(() => import('./pages/ceo/CeoChatPage'));
const CeoSettings      = lazy(() => import('./pages/ceo/CeoSettings'));
const CeoLeavePage     = lazy(() => import('./pages/ceo/CeoLeavePage'));

// Leader
const LeaderDashboard  = lazy(() => import('./pages/leader/LeaderDashboard'));
const LeaderTeam       = lazy(() => import('./pages/leader/LeaderTeam'));
const LeaderTaskList   = lazy(() => import('./pages/leader/LeaderTaskList'));
const LeaderTaskDetail = lazy(() => import('./pages/leader/LeaderTaskDetail'));
const LeaderMemberDetail = lazy(() => import('./pages/leader/LeaderMemberDetail'));
const LeaderTaskCreate = lazy(() => import('./pages/leader/LeaderTaskCreate'));
const LeaderAttendance = lazy(() => import('./pages/leader/LeaderAttendance'));
const LeaderAnnouncementCreate = lazy(() => import('./pages/leader/LeaderAnnouncementCreate'));
const LeaderReviewsOverview = lazy(() => import('./pages/leader/LeaderReviewsOverview'));
const LeaderReviewCreate = lazy(() => import('./pages/leader/LeaderReviewCreate'));
const LeaderChatPage     = lazy(() => import('./pages/leader/LeaderChatPage'));
const LeaderLeavePage    = lazy(() => import('./pages/leader/LeaderLeavePage'));
const LeaderProjects     = lazy(() => import('./pages/leader/LeaderProjects'));
const LeaderProjectDetail = lazy(() => import('./pages/leader/LeaderProjectDetail'));

// Team
const TeamDashboard       = lazy(() => import('./pages/team/Dashboard'));
const TeamTaskList        = lazy(() => import('./pages/team/TaskList'));
const TeamTaskDetail      = lazy(() => import('./pages/team/TaskDetail'));
const AttendanceHistory   = lazy(() => import('./pages/team/AttendanceHistory'));
const AnnouncementsList   = lazy(() => import('./pages/team/AnnouncementsList'));
const AnnouncementDetail  = lazy(() => import('./pages/team/AnnouncementDetail'));
const Reviews             = lazy(() => import('./pages/team/Reviews'));
const TeamChatPage        = lazy(() => import('./pages/team/ChatPage'));
const TeamProfile         = lazy(() => import('./pages/team/TeamProfile'));
const TeamLeavePage       = lazy(() => import('./pages/team/TeamLeavePage'));
const TeamProjects        = lazy(() => import('./pages/team/TeamProjects'));
const TeamProjectDetail   = lazy(() => import('./pages/team/TeamProjectDetail'));

// ── Query client ────────────────────────────────────────────
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

// ── Route guard ─────────────────────────────────────────────
function RequireAuth({ children, roles }: { children: ReactElement; roles?: Role[] }) {
  const { user, isLoading } = useAuth();

  if (isLoading) return <div className="loading-screen">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/login" replace />;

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

const NotificationsPage = lazy(() => import('./pages/notifications/NotificationsPage'));

// ── Page loading fallback ────────────────────────────────────
function PageLoader() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', color: 'var(--text-muted)' }}>
      Loading…
    </div>
  );
}

// ── App ──────────────────────────────────────────────────────
export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <ErrorBoundary>
          <AuthProvider>
            <RealtimeProvider>
              <BrowserRouter>
                <Toaster
                  position="bottom-right"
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
                  <Routes>
              {/* Public */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/accept-invite/:token" element={<AcceptInvitePage />} />

              {/* Role redirect from root */}
              <Route path="/" element={<RequireAuth><RoleRedirect /></RequireAuth>} />

              <Route path="/ceo" element={<Navigate to="/ceo/dashboard" replace />} />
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
              <Route path="/ceo/tasks" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoTasks /></RequireAuth>
              } />
              <Route path="/ceo/tasks/:id" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoTaskDetail /></RequireAuth>
              } />
              <Route path="/ceo/attendance" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoAttendance /></RequireAuth>
              } />
              <Route path="/ceo/leave" element={
                <RequireAuth roles={['CEO', 'MD']}><CeoLeavePage /></RequireAuth>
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
                <RequireAuth roles={['LEADER']}><LeaderTaskList /></RequireAuth>
              } />
              <Route path="/leader/tasks/new" element={
                <RequireAuth roles={['LEADER']}><LeaderTaskCreate /></RequireAuth>
              } />
              <Route path="/leader/tasks/:id" element={
                <RequireAuth roles={['LEADER']}><LeaderTaskDetail /></RequireAuth>
              } />
              <Route path="/leader/attendance" element={
                <RequireAuth roles={['LEADER']}><LeaderAttendance /></RequireAuth>
              } />
              <Route path="/leader/leave" element={
                <RequireAuth roles={['LEADER']}><LeaderLeavePage /></RequireAuth>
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
              <Route path="/team/attendance" element={
                <RequireAuth roles={['TEAM']}><AttendanceHistory /></RequireAuth>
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
              {/* More Team routes added per page sprint */}

              {/* Shared */}
              <Route path="/notifications" element={
                <RequireAuth><NotificationsPage /></RequireAuth>
              } />

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </BrowserRouter>
            </RealtimeProvider>
          </AuthProvider>
        </ErrorBoundary>
      </ToastProvider>
    </QueryClientProvider>
  );
}
