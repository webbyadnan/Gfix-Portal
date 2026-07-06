import { useState, useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useChatUnreadTotal } from '../../hooks/useChatUnread';
import { useToast } from '../../components/ui/Toast';
import type { Role } from '../../types';
import { GAvatar } from '../ui/GAvatar';
import { GTooltip } from '../ui/GTooltip';
import {
  LayoutDashboard, Building2, Users, CheckSquare,
  Calendar, Trophy, Megaphone, Star, MessageSquare, Bell,
  Settings, LogOut, User as UserIcon, Sun, Menu, X,
} from 'lucide-react';
import './Sidebar.css';

interface NavItem {
  label: string;
  to: string;
  icon: React.ElementType;
  badgeKey?: 'chat';
}
interface NavSection {
  title: string;
  items: NavItem[];
}

const ceoSections: NavSection[] = [
  { title: 'Overview',      items: [{ label: 'Dashboard',    to: '/ceo/dashboard',     icon: LayoutDashboard }] },
  { title: 'Organization',  items: [{ label: 'Departments',  to: '/ceo/departments',   icon: Building2 }, { label: 'People', to: '/ceo/people', icon: Users }] },
  { title: 'Operations',    items: [{ label: 'Tasks',        to: '/ceo/tasks',         icon: CheckSquare }, { label: 'Attendance', to: '/ceo/attendance', icon: Calendar }, { label: 'Leave/PTO', to: '/ceo/leave', icon: Sun }, { label: 'Leaderboard', to: '/ceo/leaderboard', icon: Trophy }] },
  { title: 'Communication', items: [{ label: 'Announcements',to: '/ceo/announcements', icon: Megaphone }, { label: 'Chat', to: '/ceo/chat', icon: MessageSquare, badgeKey: 'chat' }, { label: 'Notifications', to: '/notifications', icon: Bell }] },
  { title: 'Performance',   items: [{ label: 'Reviews',      to: '/ceo/reviews',       icon: Star }] },
];

const leaderSections: NavSection[] = [
  { title: 'Overview',      items: [{ label: 'Dashboard',    to: '/leader/dashboard',     icon: LayoutDashboard }] },
  { title: 'Management',    items: [{ label: 'My Team',      to: '/leader/team',          icon: Users }, { label: 'Tasks', to: '/leader/tasks', icon: CheckSquare }, { label: 'Attendance', to: '/leader/attendance', icon: Calendar }, { label: 'Leave/PTO', to: '/leader/leave', icon: Sun }, { label: 'Leaderboard', to: '/leader/leaderboard', icon: Trophy }] },
  { title: 'Communication', items: [{ label: 'Announcements',to: '/leader/announcements', icon: Megaphone }, { label: 'Chat', to: '/leader/chat', icon: MessageSquare, badgeKey: 'chat' }, { label: 'Notifications', to: '/notifications', icon: Bell }] },
  { title: 'Performance',   items: [{ label: 'Reviews',      to: '/leader/reviews',       icon: Star }, { label: 'My Profile', to: '/team/profile', icon: UserIcon }] },
];

const teamSections: NavSection[] = [
  { title: 'Overview',      items: [{ label: 'Dashboard',    to: '/team/dashboard',     icon: LayoutDashboard }] },
  { title: 'Work',          items: [{ label: 'My Tasks',     to: '/team/tasks',         icon: CheckSquare }, { label: 'Attendance', to: '/team/attendance', icon: Calendar }, { label: 'Leave/PTO', to: '/team/leave', icon: Sun }, { label: 'Leaderboard', to: '/team/leaderboard', icon: Trophy }] },
  { title: 'Communication', items: [{ label: 'Announcements',to: '/team/announcements', icon: Megaphone }, { label: 'Chat', to: '/team/chat', icon: MessageSquare, badgeKey: 'chat' }, { label: 'Notifications', to: '/notifications', icon: Bell }] },
  { title: 'Performance',   items: [{ label: 'Reviews',      to: '/team/reviews',       icon: Star }, { label: 'My Profile', to: '/team/profile', icon: UserIcon }] },
];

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
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { data: chatUnread = 0 } = useChatUnreadTotal();

  // Close mobile menu on navigation
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  if (!user) return null;

  const sections = sectionsMap[user.role];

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
            src="https://ik.imagekit.io/vveiuli91/Pictures/Logo%202%20White.png?updatedAt=1778654333560"
            alt="GFix Digital"
            className="sidebar__logo-img"
          />
          <span className="sidebar__logo-text">PORTAL</span>
        </div>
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

      {/* ── Section 3: Nav groups ── */}
      <nav className="sidebar__nav">
        {sections.map((section, sIdx) => {
          const badgeCount = (item: NavItem) => item.badgeKey === 'chat' ? chatUnread : 0;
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
                  return (
                    <MaybeTooltip key={item.to} label={item.label} collapsed={isCollapsed}>
                      <NavLink
                        to={item.to}
                        className={({ isActive }) =>
                          `sidebar__link${isActive ? ' sidebar__link--active' : ''}`
                        }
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
