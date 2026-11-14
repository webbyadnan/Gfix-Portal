import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { EASE_OUT } from '../../lib/motion';
import { useAuth } from '../../hooks/useAuth';
import { useChatUnreadTotal } from '../../hooks/useChatUnread';
import { useAnnouncementsUnread } from '../../hooks/useAnnouncementsUnread';
import { useToast } from '../../components/ui/Toast';
import { useSidebar } from '../../context/SidebarContext';
import type { Role } from '../../types';
import { GAvatar } from '../ui/GAvatar';
import { GTooltip } from '../ui/GTooltip';
import { roleLabel } from '../../lib/roleLabel';
import {
  LayoutDashboard, Building2, Users, CheckSquare,
  Calendar, Trophy, Megaphone, Star, MessageSquare, Bell,
  Settings, LogOut, User as UserIcon, Sun, Menu, X, FolderKanban,
  FileBarChart, CalendarCheck, BellRing, Mail, ChevronDown, Layers, History,
  PanelLeftClose, PanelLeftOpen, LifeBuoy, ShieldCheck, Award, BookOpen
} from 'lucide-react';
import { apiClient, expoApiClient } from '../../api/client';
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
type ExpoAccess = { isMember: boolean; isManager: boolean };

const ceoSections: NavSection[] = [
  { title: 'Overview',      items: [{ label: 'Dashboard',    to: '/ceo/dashboard',     icon: LayoutDashboard }] },
  { title: 'Management',    items: [
      { label: 'Team', to: '/ceo/people', icon: Users },
      { label: 'Projects', to: '/ceo/projects', icon: FolderKanban },
      { label: 'Departments',  to: '/ceo/departments',   icon: Building2 }
  ] },
  { title: 'Operations',    items: [{ label: 'Tasks',        to: '/ceo/tasks',         icon: CheckSquare }, { label: 'Service Requests', to: '/service-requests', icon: Layers }, { label: 'Leave/PTO', to: '/ceo/leave', icon: Sun }, { label: 'Support', to: '/ceo/support', icon: LifeBuoy }, { label: 'Certificates', to: '/om/certificates', icon: Award }, { label: 'Activity Log', to: '/ceo/activity', icon: History }] },
  { title: 'Communication', items: [{ label: 'Announcements',to: '/ceo/announcements', icon: Megaphone, badgeKey: 'announcements' as const }, { label: 'Knowledge Base', to: '/wiki', icon: BookOpen }, { label: 'Chat', to: '/ceo/chat', icon: MessageSquare, badgeKey: 'chat' }, { label: 'Meetings', to: '/meetings', icon: Calendar }, { label: 'Notifications', to: '/notifications', icon: Bell }] },
  { title: 'Performance',   items: [{ label: 'Reviews',      to: '/ceo/reviews',       icon: Star }, { label: 'Leaderboard', to: '/leaderboard', icon: Trophy }, { label: 'My Profile', to: '/team/profile', icon: UserIcon }] },
];

const leaderSections: NavSection[] = [
  { title: 'Overview',      items: [{ label: 'Dashboard',    to: '/leader/dashboard',     icon: LayoutDashboard }] },
  { title: 'Management',    items: [{ label: 'My Team',      to: '/leader/team',          icon: Users }] },
  { title: 'Work',          items: [
      { label: 'Projects', to: '/leader/projects', icon: FolderKanban },
      { label: 'Team Projects', to: '/team/projects', icon: FolderKanban },
      { label: 'Tasks', to: '/leader/tasks', icon: CheckSquare },
      { label: 'Service Requests', to: '/service-requests', icon: Layers },
      { label: 'Leave/PTO', to: '/leader/leave', icon: Sun },
      { label: 'Team Leave History', to: '/leader/leave/history', icon: History }
  ] },
  { title: 'Communication', items: [{ label: 'Announcements',to: '/leader/announcements', icon: Megaphone, badgeKey: 'announcements' as const }, { label: 'Knowledge Base', to: '/wiki', icon: BookOpen }, { label: 'Chat', to: '/leader/chat', icon: MessageSquare, badgeKey: 'chat' }, { label: 'Meetings', to: '/meetings', icon: Calendar }, { label: 'Notifications', to: '/notifications', icon: Bell }] },
  { title: 'Performance',   items: [{ label: 'Reviews',      to: '/leader/reviews',       icon: Star }, { label: 'My Profile', to: '/team/profile', icon: UserIcon }] },
];

const teamSections: NavSection[] = [
  { title: 'Overview',      items: [{ label: 'Dashboard',    to: '/team/dashboard',     icon: LayoutDashboard }] },
  { title: 'Work',          items: [{ label: 'My Tasks',     to: '/team/tasks',         icon: CheckSquare }, { label: 'Service Requests', to: '/service-requests', icon: Layers }, { label: 'Projects', to: '/team/projects', icon: FolderKanban }, { label: 'Leave/PTO', to: '/team/leave', icon: Sun }] },
  { title: 'Communication', items: [{ label: 'Announcements',to: '/team/announcements', icon: Megaphone, badgeKey: 'announcements' as const }, { label: 'Knowledge Base', to: '/wiki', icon: BookOpen }, { label: 'Chat', to: '/team/chat', icon: MessageSquare, badgeKey: 'chat' }, { label: 'Meetings', to: '/meetings', icon: Calendar }, { label: 'Notifications', to: '/notifications', icon: Bell }] },
  { title: 'Performance',   items: [{ label: 'Reviews',      to: '/team/reviews',       icon: Star }, { label: 'My Profile', to: '/team/profile', icon: UserIcon }] },
];

const omSections: NavSection[] = [
  {
    title: 'Operations Menu',
    items: [
      { label: 'Dashboard',      to: '/om/dashboard',      icon: LayoutDashboard },
      { label: 'Inbox',          to: '/om/chat',           icon: MessageSquare },
      { label: 'Tasks',          to: '/om/tasks',          icon: CheckSquare },
      { label: 'Service Requests', to: '/service-requests', icon: Layers },
      { label: 'Projects',       to: '/om/projects',       icon: FolderKanban },
      { label: 'Knowledge Base', to: '/wiki',              icon: BookOpen },
      { label: 'Reports',        to: '/om/reports',        icon: FileBarChart },
      { label: 'Leave Requests', to: '/om/leave',          icon: CalendarCheck },
      { label: 'Meetings',       to: '/om/meetings',       icon: Calendar },
      { label: 'Announcements',  to: '/ceo/announcements', icon: Megaphone },
      { label: 'Broadcast',      to: '/om/notifications',  icon: BellRing },
      { label: 'Email Compose',  to: '/om/email',          icon: Mail },
      { label: 'Support',        to: '/support-dashboard', icon: LifeBuoy },
      { label: 'Certificates',   to: '/om/certificates',  icon: Award },
      { label: 'Activity Log',   to: '/om/activity',      icon: History },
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
for (const sections of new Set(Object.values(sectionsMap))) {
  sections.splice(1, 0, { title: 'Special event', items: [{ label: 'Malakand Expo', to: '/malakand-expo', icon: Layers }] });
}
omSections.splice(1, 0, { title: 'Special event', items: [{ label: 'Malakand Expo', to: '/malakand-expo', icon: Layers }] });
subOmSections.splice(1, 0, { title: 'Special event', items: [{ label: 'Malakand Expo', to: '/malakand-expo', icon: Layers }] });

// Tooltip wrapper — only active when collapsed
function MaybeTooltip({ label, collapsed, children }: { label: string; collapsed: boolean; children: React.ReactElement }) {
  if (!collapsed) return children;
  return <GTooltip content={label} side="right">{children}</GTooltip>;
}

type ExpoAccessCache = { isMember: true; isManager?: boolean; updatedAt: number };
const expoAccessCacheKey = (userId: string) => `gfix-expo-access:${userId}`;
const readExpoAccessCache = (userId?: string): ExpoAccessCache | undefined => {
  if (!userId) return undefined;
  try {
    const cached = JSON.parse(localStorage.getItem(expoAccessCacheKey(userId)) || 'null') as ExpoAccessCache | null;
    return cached?.isMember && Number.isFinite(cached.updatedAt) ? cached : undefined;
  } catch { return undefined; }
};

export default function Sidebar() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const { collapsed: isCollapsed, toggle: toggleCollapsed } = useSidebar();
  const [mobileOpen, setMobileOpen] = useState(false);
  // Matches the mobile media query in Sidebar.css (<=768px). Mobile has no
  // collapsed rail at all — the hamburger opens a full expanded drawer, so the
  // collapsed class, rail mode and showFull are all gated on `isMobile`.
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 768px)').matches,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(max-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  const handleSidebarToggle = () => {
    // Mobile has no collapsed rail — the collapse button is hidden there, so
    // this only fires on desktop where it toggles the rail.
    toggleCollapsed();
  };

  // Per-section collapse state — persisted so a user's tidy sidebar survives a
  // refresh. Guarded against blocked localStorage, same as the theme script.
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(() => {
    try {
      const saved = localStorage.getItem('gfix-sidebar-collapsed-sections');
      return saved ? new Set<string>(JSON.parse(saved)) : new Set<string>();
    } catch {
      return new Set<string>();
    }
  });

  const reducedMotion = useReducedMotion();

  const toggleSection = (title: string) => {
    setCollapsedSections((prev) => {
      const next = new Set(prev);
      if (next.has(title)) {
        next.delete(title);
      } else {
        next.add(title);
      }
      try {
        localStorage.setItem('gfix-sidebar-collapsed-sections', JSON.stringify([...next]));
      } catch {
        /* blocked storage — state still works for this session */
      }
      return next;
    });
  };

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
  const cachedExpoAccess = readExpoAccessCache(user?.id);
  const { data: expoAccess } = useQuery({
    queryKey: ['expo-access', user?.id],
    enabled: !!user,
    initialData: cachedExpoAccess ? { isMember: true, isManager: cachedExpoAccess.isManager === true } : undefined,
    initialDataUpdatedAt: cachedExpoAccess?.updatedAt,
    // Membership can be granted while the portal is already open. Do not let
    // one transient mobile-network failure hide the event link for a session.
    staleTime: 60_000,
    retry: 3,
    retryDelay: attempt => Math.min(1_000 * 2 ** attempt, 8_000),
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchInterval: query => query.state.data?.isMember ? false : 30_000,
    queryFn: async () => {
      const access = (await expoApiClient.get<ExpoAccess>('/api/expo/access', {
        headers: { 'Cache-Control': 'no-store' },
      })).data;
      try {
        if (access.isMember && user?.id) localStorage.setItem(expoAccessCacheKey(user.id), JSON.stringify({ isMember: true, isManager: access.isManager === true, updatedAt: Date.now() }));
        else if (user?.id) localStorage.removeItem(expoAccessCacheKey(user.id));
      } catch { /* Storage is optional; the API response remains authoritative. */ }
      return access;
    },
  });
  const showLeaderProjects = projectVis?.showLeaderProjects ?? false;
  const showTeamProjects = projectVis?.showTeamProjects ?? false;

  // Warm this role's main page chunks during idle time so the first navigation
  // to each is instant (hovering a link warms it too, via prefetchPath).
  useEffect(() => {
    if (!user) return;
    const sections = sectionsMap[user.role] ?? [];
    prefetchRoleRoutes(sections.flatMap(s => s.items.filter(i => i.to !== '/malakand-expo').map(i => i.to)));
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
  if (!expoAccess?.isManager) activeSections = activeSections.filter(section => section.title !== 'Special event');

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

  // Sections containing the current route are kept expanded ("auto-open active
  // section") so a persisted collapse can never hide the page you're on.
  const activeSectionTitles = new Set(
    activeSections
      .filter((section) =>
        section.items.some(
          (item) => location.pathname === item.to || location.pathname.startsWith(item.to + '/'),
        ),
      )
      .map((section) => section.title),
  );

  // The final expanded/collapsed view per section. In the 64px rail the header
  // collapses to a bare chevron, but it is still a working toggle, so rail mode
  // honours a persisted collapse too; otherwise a persisted collapse wins
  // unless the section holds the current route. The mobile drawer counts as
  // expanded even when the desktop rail is collapsed, so its headers stay
  // interactive.
  const railMode = !isMobile && isCollapsed && !mobileOpen;
  // The mobile drawer always renders fully expanded content — a desktop
  // collapsed state must never leak into it. `showFull` is the single source of
  // truth for "render labels / expanded chrome" (nav labels, footer text,
  // view-switcher dropdown), and `collapsed` for MaybeTooltip uses its inverse.
  const showFull = !isCollapsed || mobileOpen || isMobile;
  const openSections = new Set(
    activeSections
      .filter((section) =>
        !collapsedSections.has(section.title) || activeSectionTitles.has(section.title),
      )
      .map((section) => section.title),
  );

  const settingsPath = user.role === 'CEO' || user.role === 'MD' ? '/ceo/settings' : null;
  // Same slot-proofing as the nav links: a function className breaks when Radix
  // Slot forwards it to the DOM (class becomes the function's stringified
  // source), so this must be a plain string or the collapsed-rail CSS for the
  // footer link silently never applies.
  const isSettingsActive = !!settingsPath && (
    location.pathname === settingsPath || location.pathname.startsWith(settingsPath + '/')
  );

  const handleLogout = () => {
    toast.info('Signed out successfully.');
    logout();
    navigate('/login');
  };

  return (
    <>
      {/* Overlay backdrop — mobile only */}
      {mobileOpen && <div className="sidebar__overlay" onClick={() => setMobileOpen(false)} />}

      <aside className={`sidebar ${isCollapsed && !isMobile ? 'sidebar--collapsed' : ''} ${mobileOpen ? 'sidebar--mobile-open' : ''}`}>
      {/* ── Section 1: Logo + mobile toggle ── */}
      <div className="sidebar__logo">
        <div className="sidebar__logo-wordmark">
          <img
            src="/Logo%202%20Black%20Theme.png"
            alt="GFix Digital"
            className="sidebar__logo-img sidebar__logo-img--dark"
          />
          <img
            src="/Logo%202%20White%20Theme.png"
            alt="GFix Digital"
            className="sidebar__logo-img sidebar__logo-img--light"
          />
          <span className="sidebar__logo-text">PORTAL</span>
        </div>

        {/* Desktop collapse toggle — hidden on mobile, which uses the drawer. */}
        <GTooltip content={`${isCollapsed ? 'Expand' : 'Collapse'} sidebar  ⌘B`} side="right">
          <button
            className="sidebar__collapse-btn"
            onClick={handleSidebarToggle}
            aria-expanded={!isCollapsed}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed && !mobileOpen ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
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
        {showFull && (
          <div className="sidebar__user-info">
            <p className="sidebar__user-name">{user.name}</p>
            <span className="sidebar__user-role-badge">{roleLabel(user)}</span>
          </div>
        )}
      </div>

      {/* ── Section 2.5: OM View Switcher ── */}
      {(user.isOM || user.isSubOM) && (
        <div className="sidebar__view-switcher">
          {showFull ? (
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
              {railMode ? (
                /* Rail: the section header collapses to a bare centred chevron —
                   no title, but still a working toggle for that section. */
                <button
                  className="sidebar__section-toggle sidebar__section-toggle--rail"
                  onClick={() => toggleSection(section.title)}
                  aria-expanded={openSections.has(section.title)}
                  aria-label={section.title}
                  aria-controls={`sidebar-section-${sIdx}`}
                >
                  <ChevronDown
                    size={14}
                    className={`sidebar__section-toggle__chevron${openSections.has(section.title) ? ' sidebar__section-toggle__chevron--open' : ''}`}
                  />
                </button>
              ) : (
                /* Expanded: the header always shows title + chevron, in both the
                   open and closed section states. */
                <button
                  className="sidebar__section-toggle"
                  onClick={() => toggleSection(section.title)}
                  aria-expanded={openSections.has(section.title)}
                  aria-controls={`sidebar-section-${sIdx}`}
                >
                  <span className="sidebar__section-title">{section.title}</span>
                  <ChevronDown
                    size={14}
                    className={`sidebar__section-toggle__chevron${openSections.has(section.title) ? ' sidebar__section-toggle__chevron--open' : ''}`}
                  />
                </button>
              )}
              <motion.div
                id={`sidebar-section-${sIdx}`}
                className="sidebar__section-items"
                initial={false}
                animate={openSections.has(section.title)
                  ? { height: 'auto', opacity: 1, visibility: 'visible' }
                  : { height: 0, opacity: 0, visibility: 'hidden' }}
                transition={{ duration: reducedMotion ? 0 : 0.26, ease: EASE_OUT }}
                style={{ overflow: 'hidden' }}
              >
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
                    <MaybeTooltip key={item.to} label={item.label} collapsed={!showFull}>
                      <NavLink
                        to={item.to}
                        onMouseEnter={() => prefetchPath(item.to)}
                        onFocus={() => prefetchPath(item.to)}
                        className={`sidebar__link${isActive ? ' sidebar__link--active' : ''}`}
                      >
                        <span className="sidebar__icon">
                          <Icon size={18} strokeWidth={1.5} />
                          {!showFull && count > 0 && (
                            <span className="sidebar__badge sidebar__badge--dot" />
                          )}
                        </span>
                        {showFull && (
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
              </motion.div>
            </div>
          );
        })}
      </nav>

      {/* ── Section 4: Footer (Settings + Sign out) ── */}
      <div className="sidebar__footer">
        {settingsPath && (
          <MaybeTooltip label="Settings" collapsed={!showFull}>
            <NavLink
              to={settingsPath}
              className={`sidebar__footer-link${isSettingsActive ? ' sidebar__footer-link--active' : ''}`}
              style={{ position: 'relative' }}
            >
              <Settings size={18} strokeWidth={1.5} style={{ flexShrink: 0 }} />
              {showFull && <span>Settings</span>}
            </NavLink>
          </MaybeTooltip>
        )}

        <MaybeTooltip label="Sign out" collapsed={!showFull}>
          <button className="sidebar__footer-link sidebar__footer-link--danger" onClick={handleLogout}>
            <LogOut size={18} strokeWidth={1.5} style={{ flexShrink: 0 }} />
            {showFull && <span>Sign out</span>}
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
