import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useChatUnreadTotal } from '../../hooks/useChatUnread';
import { useAnnouncementsUnread } from '../../hooks/useAnnouncementsUnread';
import { useToast } from '../../components/ui/Toast';
import { useSidebar } from '../../context/SidebarContext';
import type { Role } from '../../types';
import { GAvatar } from '../ui/GAvatar';
import { GTooltip } from '../ui/GTooltip';
import {
  LayoutDashboard, Building2, Users, CheckSquare,
  Calendar, Trophy, Megaphone, Star, MessageSquare, Bell,
  Settings, LogOut, User as UserIcon, Sun, Menu, X, FolderKanban,
  FileBarChart, CalendarCheck, BellRing, Mail, ChevronDown, Layers, History,
  PanelLeftClose, PanelLeftOpen, LifeBuoy, ShieldCheck
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { prefetchPath, prefetchRoleRoutes } from '../../lib/routePrefetch';
import './Sidebar.css';

interface NavItem {
  label: string;
  to: string;
  icon: React.ElementType;
  badgeKey?: 'chat' | 'announcements';
}
interface NavSection {
  title: string;
  items: NavItem[];
}

const ceoSections: NavSection[] = [
  { title: 'Overview',      items: [{ label: 'Dashboard',    to: '/ceo/dashboard',     icon: LayoutDashboard }] },
  { title: 'Management',    items: [
      { label: 'Team', to: '/ceo/people', icon: Users },
      { label: 'Projects', to: '/ceo/projects', icon: FolderKanban },
      { label: 'Departments',  to: '/ceo/departments',   icon: Building2 }
  ] },
  { title: 'Operations',    items: [{ label: 'Tasks',        to: '/ceo/tasks',         icon: CheckSquare }, { label: 'Leave/PTO', to: '/ceo/leave', icon: Sun }, { label: 'Support', to: '/ceo/support', icon: LifeBuoy }, { label: 'Activity Log', to: '/ceo/activity', icon: History }] },
  { title: 'Communication', items: [{ label: 'Announcements',to: '/ceo/announcements', icon: Megaphone, badgeKey: 'announcements' as const }, { label: 'Chat', to: '/ceo/chat', icon: MessageSquare, badgeKey: 'chat' }, { label: 'Meetings', to: '/meetings', icon: Calendar }, { label: 'Notifications', to: '/notifications', icon: Bell }] },
  { title: 'Performance',   items: [{ label: 'Reviews',      to: '/ceo/reviews',       icon: Star }, { label: 'Leaderboard', to: '/leaderboard', icon: Trophy }, { label: 'My Profile', to: '/team/profile', icon: UserIcon }] },
];

const leaderSections: NavSection[] = [
  { title: 'Overview',      items: [{ label: 'Dashboard',    to: '/leader/dashboard',     icon: LayoutDashboard }] },
  { title: 'Management',    items: [{ label: 'My Team',      to: '/leader/team',          icon: Users }] },
  { title: 'Work',          items: [
      { label: 'Projects', to: '/leader/projects', icon: FolderKanban },
      { label: 'Team Projects', to: '/team/projects', icon: FolderKanban },
      { label: 'Tasks', to: '/leader/tasks', icon: CheckSquare },
      { label: 'Leave/PTO', to: '/leader/leave', icon: Sun },
      { label: 'Team Leave History', to: '/leader/leave/history', icon: History }
  ] },
  { title: 'Communication', items: [{ label: 'Announcements',to: '/leader/announcements', icon: Megaphone, badgeKey: 'announcements' as const }, { label: 'Chat', to: '/leader/chat', icon: MessageSquare, badgeKey: 'chat' }, { label: 'Meetings', to: '/meetings', icon: Calendar }, { label: 'Notifications', to: '/notifications', icon: Bell }] },
  { title: 'Performance',   items: [{ label: 'Reviews',      to: '/leader/reviews',       icon: Star }, { label: 'My Profile', to: '/team/profile', icon: UserIcon }] },
];

const teamSections: NavSection[] = [
  { title: 'Overview',      items: [{ label: 'Dashboard',    to: '/team/dashboard',     icon: LayoutDashboard }] },
  { title: 'Work',          items: [{ label: 'My Tasks',     to: '/team/tasks',         icon: CheckSquare }, { label: 'Projects', to: '/team/projects', icon: FolderKanban }, { label: 'Leave/PTO', to: '/team/leave', icon: Sun }] },
  { title: 'Communication', items: [{ label: 'Announcements',to: '/team/announcements', icon: Megaphone, badgeKey: 'announcements' as const }, { label: 'Chat', to: '/team/chat', icon: MessageSquare, badgeKey: 'chat' }, { label: 'Meetings', to: '/meetings', icon: Calendar }, { label: 'Notifications', to: '/notifications', icon: Bell }] },
  { title: 'Performance',   items: [{ label: 'Reviews',      to: '/team/reviews',       icon: Star }, { label: 'My Profile', to: '/team/profile', icon: UserIcon }] },
];

const omSections: NavSection[] = [
  {
    title: 'Operations Menu',
    items: [
      { label: 'Dashboard',      to: '/om/dashboard',      icon: LayoutDashboard },
      { label: 'Inbox',          to: '/om/chat',           icon: MessageSquare },
      { label: 'Tasks',          to: '/om/tasks',          icon: CheckSquare },
      { label: 'Projects',       to: '/om/projects',       icon: FolderKanban },
      { label: 'Reports',        to: '/om/reports',        icon: FileBarChart },
      { label: 'Leave Requests', to: '/om/leave',          icon: CalendarCheck },
      { label: 'Meetings',       to: '/om/meetings',       icon: Calendar },
      { label: 'Announcements',  to: '/ceo/announcements', icon: Megaphone },
      { label: 'Broadcast',      to: '/om/notifications',  icon: BellRing },
      { label: 'Email Compose',  to: '/om/email',          icon: Mail },
      { label: 'Support',        to: '/support-dashboard', icon: LifeBuoy },
    ]
  }
];

// Sub-OM: the same Operations menu without Leave Requests. Derived from
// omSections rather than duplicated so a new OM item can't silently go missing
// here — only the deliberate exclusion is listed.
const SUB_OM_EXCLUDED = ['/om/leave'];

const subOmSections: NavSection[] = omSections.map((section) => ({
  ...section,
  items: section.items.filter((item) => !SUB_OM_EXCLUDED.includes(item.to)),
}));

const sectionsMap: Record<Role, NavSection[]> = {
  CEO: ceoSections, MD: ceoSections, LEADER: leaderSections, TEAM: teamSections,
};

// Tooltip wrapper — only active when collapsed
function MaybeTooltip({ label, collapsed, children }: { label: string; collapsed: boolean; children: React.ReactElement }) {
  if (!collapsed) return children;
  return <GTooltip content={label} side="right">{children}</GTooltip>;
}

export default function Sidebar() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const { collapsed: isCollapsed, toggle: toggleCollapsed } = useSidebar();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Auto-close the drawer whenever the user navigates
  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  // Lock body scroll while the drawer is open (native-app feel)
  useEffect(() => {
    if (mobileOpen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => { document.body.style.overflow = prev; };
    }
  }, [mobileOpen]);
  const { data: chatUnread = 0 } = useChatUnreadTotal();
  const announcementsUnread = useAnnouncementsUnread();
  const isOnChatPage = location.pathname.includes('/chat');
  const isOnAnnouncementsPage = location.pathname.includes('/announcements');

  // OM specific states — persisted in localStorage so navigation doesn't reset the view
  const [omView, setOmView] = useState<'overview' | 'operations'>(() =>
    (localStorage.getItem('gfix-om-view') as 'overview' | 'operations') || 'overview'
  );
  const [omDropdownOpen, setOmDropdownOpen] = useState(false);

  const switchOmView = (v: 'overview' | 'operations') => {
    setOmView(v);
    localStorage.setItem('gfix-om-view', v);
    setOmDropdownOpen(false);
    if (v === 'overview' && location.pathname.startsWith('/om/')) {
      const dashPath = user?.role === 'CEO' || user?.role === 'MD' ? '/ceo/dashboard'
        : user?.role === 'LEADER' ? '/leader/dashboard'
        : '/team/dashboard';
      navigate(dashPath);
    }
  };

  // Auto-switch to Operations when navigating to any /om/ path
  useEffect(() => {
    if ((user?.isOM || user?.isSubOM) && location.pathname.startsWith('/om/') && omView !== 'operations') {
      setOmView('operations');
      localStorage.setItem('gfix-om-view', 'operations');
    }
  }, [location.pathname, user?.isOM, user?.isSubOM]);

  // Close mobile menu & dropdown on navigation
  useEffect(() => {
    setMobileOpen(false);
    setOmDropdownOpen(false);
  }, [location.pathname]);

  // Whether to show the Leader "Projects" / "Team Projects" links depends on
  // whether the user actually has any. Cached via react-query (5-min staleTime)
  // so the links render instantly from cache on every navigation — previously
  // this ran 4 requests on every page mount and the links vanished then popped
  // back in while they resolved.
  const { data: projectVis } = useQuery({
    queryKey: ['sidebar-project-visibility', user?.id],
    enabled: user?.role === 'LEADER',
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const [activeRes, archivedRes, teamActiveRes, teamArchivedRes] = await Promise.all([
        apiClient.get('/api/leader/projects?status=ACTIVE'),
        apiClient.get('/api/leader/projects?status=ARCHIVED'),
        apiClient.get('/api/team/projects?status=ACTIVE'),
        apiClient.get('/api/team/projects?status=ARCHIVED'),
      ]);
      const hasLeaderProjects = (activeRes.data?.length || 0) + (archivedRes.data?.length || 0) > 0;
      const allTeamProjects = [...(teamActiveRes.data || []), ...(teamArchivedRes.data || [])];
      const memberOnlyProjects = allTeamProjects.filter((p: { leaderId: string }) => p.leaderId !== user!.id);
      return { showLeaderProjects: hasLeaderProjects, showTeamProjects: memberOnlyProjects.length > 0 };
    },
  });
  const showLeaderProjects = projectVis?.showLeaderProjects ?? false;
  const showTeamProjects = projectVis?.showTeamProjects ?? false;

  // Warm this role's main page chunks during idle time so the first navigation
  // to each is instant (hovering a link warms it too, via prefetchPath).
  useEffect(() => {
    if (!user) return;
    const sections = sectionsMap[user.role] ?? [];
    prefetchRoleRoutes(sections.flatMap(s => s.items.map(i => i.to)));
  }, [user?.role]);

  if (!user) return null;

  // Determine active sections based on role and OM dropdown state
  let activeSections = sectionsMap[user.role];
  
  if (user.role === 'LEADER') {
    activeSections = activeSections.map(section => {
      if (section.title === 'Work') {
        return {
          ...section,
          items: section.items.filter(item => {
            if (item.to === '/leader/projects') return showLeaderProjects;
            if (item.to === '/team/projects') return showTeamProjects;
            return true;
          })
        };
      }
      return section;
    });
  }

  // If user is OM or Sub-OM and toggled to Operations view, overwrite sections
  // with the operations links they're entitled to.
  if ((user.isOM || user.isSubOM) && omView === 'operations') {
    activeSections = user.isOM ? omSections : subOmSections;
  }

  // A Support Agent keeps their ordinary role menu, so the queue has to be
  // added into it. They have no Operations view to switch to, which is the
  // whole point of the role: the queue and nothing else.
  if (user.isSupportAgent && !user.isOM && !user.isSubOM) {
    activeSections = activeSections.map((section) =>
      section.title === 'Communication'
        ? { ...section, items: [...section.items, { label: 'Support Queue', to: '/support-dashboard', icon: LifeBuoy }] }
        : section,
    );
  }

  // A Co-Leader keeps their ordinary TEAM menu — it's task-only leader power,
  // not a role change — so the department task view is added into their Work
  // section rather than switching them to the Leader sidebar.
  if (user.isCoLeader) {
    activeSections = activeSections.map((section) =>
      section.title === 'Work'
        ? { ...section, items: [...section.items, { label: 'Team Tasks', to: '/leader/tasks', icon: ShieldCheck }] }
        : section,
    );
  }

  const settingsPath = user.role === 'CEO' || user.role === 'MD' ? '/ceo/settings' : null;

  const handleLogout = () => {
    toast.info('Signed out successfully.');
    logout();
    navigate('/login');
  };

  return (
    <>
      {/* Overlay backdrop — mobile only */}
      {mobileOpen && <div className="sidebar__overlay" onClick={() => setMobileOpen(false)} />}

      <aside className={`sidebar ${isCollapsed ? 'sidebar--collapsed' : ''} ${mobileOpen ? 'sidebar--mobile-open' : ''}`}>
      {/* ── Section 1: Logo + mobile toggle ── */}
      <div className="sidebar__logo">
        <div className="sidebar__logo-wordmark">
          <img
            src="https://ik.imagekit.io/vveiuli91/Pictures/Logo%202%20Black%20Theme.png"
            alt="GFix Digital"
            className="sidebar__logo-img sidebar__logo-img--dark"
          />
          <img
            src="https://ik.imagekit.io/vveiuli91/Pictures/Logo%202.png?updatedAt=1778654364670"
            alt="GFix Digital"
            className="sidebar__logo-img sidebar__logo-img--light"
          />
          <span className="sidebar__logo-text">PORTAL</span>
        </div>

        {/* Desktop collapse toggle — hidden on mobile, which uses the drawer. */}
        <GTooltip content={`${isCollapsed ? 'Expand' : 'Collapse'} sidebar  ⌘B`} side="right">
          <button
            className="sidebar__collapse-btn"
            onClick={toggleCollapsed}
            aria-expanded={!isCollapsed}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </button>
        </GTooltip>

        {/* Mobile close button */}
        <button
          className="sidebar__mobile-close"
          onClick={() => setMobileOpen(false)}
          aria-label="Close menu"
        >
          <X size={18} />
        </button>
      </div>

      {/* ── Section 2: User profile strip ── */}
      <div className="sidebar__user-strip">
        <div className="sidebar__user-icon-wrap">
          <GAvatar src={user.avatarUrl} name={user.name} size="sm" />
        </div>
        {(!isCollapsed || mobileOpen) && (
          <div className="sidebar__user-info">
            <p className="sidebar__user-name">{user.name}</p>
            <span className="sidebar__user-role-badge">{user.role}</span>
          </div>
        )}
      </div>

      {/* ── Section 2.5: OM View Switcher ── */}
      {(user.isOM || user.isSubOM) && (
        <div className="sidebar__view-switcher">
          {!isCollapsed ? (
            <>
              <button
                className="sidebar__view-btn"
                onClick={() => setOmDropdownOpen(!omDropdownOpen)}
              >
                {omView === 'overview' ? 'Overview' : 'Operations'}
                <ChevronDown size={16} />
              </button>
              {omDropdownOpen && (
                <div className="sidebar__view-dropdown">
                  <button
                    className={`sidebar__view-option ${omView === 'overview' ? 'sidebar__view-option--active' : ''}`}
                    onClick={() => switchOmView('overview')}
                  >
                    Overview
                  </button>
                  <button
                    className={`sidebar__view-option ${omView === 'operations' ? 'sidebar__view-option--active' : ''}`}
                    onClick={() => switchOmView('operations')}
                  >
                    Operations
                  </button>
                </div>
              )}
            </>
          ) : (
            <MaybeTooltip label={omView === 'overview' ? 'Switch to Operations' : 'Switch to Overview'} collapsed={true}>
              <button
                className={`sidebar__view-btn-collapsed ${omView === 'operations' ? 'sidebar__view-btn-collapsed--active' : ''}`}
                onClick={() => switchOmView(omView === 'overview' ? 'operations' : 'overview')}
              >
                <Layers size={18} />
              </button>
            </MaybeTooltip>
          )}
        </div>
      )}

      {/* ── Section 3: Nav groups ── */}
      <nav className="sidebar__nav">
        {activeSections.map((section, sIdx) => {
          const badgeCount = (item: NavItem) => {
            if (item.badgeKey === 'chat') return isOnChatPage ? 0 : chatUnread;
            if (item.badgeKey === 'announcements') return isOnAnnouncementsPage ? 0 : announcementsUnread;
            return 0;
          };
          return (
            <div key={section.title} className="sidebar__section">
              {!isCollapsed
                ? <div className="sidebar__section-title">{section.title}</div>
                : sIdx > 0 && <div className="sidebar__divider" />
              }
              <div className="sidebar__section-items">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const count = badgeCount(item);
                  // NavLink accepts a function for `className` to receive
                  // `isActive`, but this NavLink is wrapped in Radix's
                  // TooltipPrimitive.Trigger via MaybeTooltip / GTooltip. Slot
                  // (asChild) passes the function straight to the DOM, where
                  // the class attribute gets set to the function's stringified
                  // source ("({ isActive }) => `sidebar__link...`"). Every CSS
                  // rule targeting .sidebar__link has therefore been
                  // silently no-op'ing on the actual rendered elements.
                  // Fix: compute isActive here with useLocation so className
                  // is a plain string — Slot forwards strings unchanged.
                  const isActive =
                    location.pathname === item.to ||
                    location.pathname.startsWith(item.to + '/');
                  return (
                    <MaybeTooltip key={item.to} label={item.label} collapsed={isCollapsed}>
                      <NavLink
                        to={item.to}
                        onMouseEnter={() => prefetchPath(item.to)}
                        onFocus={() => prefetchPath(item.to)}
                        className={`sidebar__link${isActive ? ' sidebar__link--active' : ''}`}
                      >
                        <span className="sidebar__icon">
                          <Icon size={18} strokeWidth={1.5} />
                          {isCollapsed && count > 0 && (
                            <span className="sidebar__badge sidebar__badge--dot" />
                          )}
                        </span>
                        {!isCollapsed && (
                          <>
                            <span className="sidebar__label">{item.label}</span>
                            {count > 0 && (
                              <span className="sidebar__badge">{count > 99 ? '99+' : count}</span>
                            )}
                          </>
                        )}
                      </NavLink>
                    </MaybeTooltip>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* ── Section 4: Footer (Settings + Sign out) ── */}
      <div className="sidebar__footer">
        {settingsPath && (
          <MaybeTooltip label="Settings" collapsed={isCollapsed}>
            <NavLink
              to={settingsPath}
              className={({ isActive }) =>
                `sidebar__footer-link${isActive ? ' sidebar__footer-link--active' : ''}`
              }
              style={{ position: 'relative' }}
            >
              <Settings size={18} strokeWidth={1.5} style={{ flexShrink: 0 }} />
              {!isCollapsed && <span>Settings</span>}
            </NavLink>
          </MaybeTooltip>
        )}

        <MaybeTooltip label="Sign out" collapsed={isCollapsed}>
          <button className="sidebar__footer-link sidebar__footer-link--danger" onClick={handleLogout}>
            <LogOut size={18} strokeWidth={1.5} style={{ flexShrink: 0 }} />
            {!isCollapsed && <span>Sign out</span>}
          </button>
        </MaybeTooltip>
      </div>
    </aside>

      {/* Floating hamburger — visible only on mobile when sidebar is closed */}
      <button
        className="sidebar__hamburger"
        onClick={() => setMobileOpen(true)}
        aria-label="Open menu"
      >
        <Menu size={20} />
      </button>
    </>
  );
}