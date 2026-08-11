import { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation, NavLink } from 'react-router-dom';
import { Search, Bell, BellRing, User, LogOut, ClipboardList, Megaphone, Star, MessageCircle, CheckCircle2, Sun, Moon, Monitor } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../context/ThemeContext';
import { useNotifications } from '../../hooks/useNotifications';
import { useFeatureFlags } from '../../hooks/useFeatureFlags';
import { GAvatar } from '../../components/ui/GAvatar';
import { useToast } from '../../components/ui/Toast';
import { useQueryClient, useMutation } from '@tanstack/react-query';

import { notificationsApi, type AppNotification, type NotificationType } from '../../api/notifications';
import { isPushSupported, ensurePushSubscribed } from '../../lib/push';
import { isIOSDevice, isStandalonePWA } from '../../hooks/useInstallPrompt';
import './Topbar.css';

interface TopbarProps {
  title: string;
  /** Optional parent label for breadcrumb display */
  parent?: string;
}

// ── Route → readable title mapping (used when title isn't passed) ──
const ROUTE_TITLES: Record<string, string> = {
  dashboard: 'Dashboard', tasks: 'Tasks', attendance: 'Attendance',
  leaderboard: 'Leaderboard', announcements: 'Announcements', chat: 'Chat',
  reviews: 'Reviews', departments: 'Departments', people: 'People',
  settings: 'Settings', profile: 'My Profile', team: 'My Team', leave: 'Leave / PTO',
};

/**
 * Which modifier to show in the shortcut hint.
 *
 * Read once at module load: the platform cannot change mid-session, and the
 * hint is cosmetic, so a wrong guess on an exotic UA costs nothing. `platform`
 * is deprecated but still the most reliable signal across current browsers.
 */
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

function relativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function NotifIcon({ type }: { type: NotificationType }) {
  const p = { size: 14 };
  switch (type) {
    case 'TASK_ASSIGNED':  return <ClipboardList {...p} />;
    case 'ANNOUNCEMENT':   return <Megaphone {...p} />;
    case 'REVIEW':         return <Star {...p} />;
    case 'CHAT_MESSAGE':   return <MessageCircle {...p} />;
    default:               return <Bell {...p} />;
  }
}

export default function Topbar({ title, parent }: TopbarProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const { theme, cycleTheme } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { notifications, unreadCount, isLoading, markAsRead, markAllAsRead } = useNotifications();
  // Same flag the palette checks. Showing an entry point to a search that is
  // switched off would just be a button that opens an empty box.
  const { enabled: flagEnabled } = useFeatureFlags();
  const searchEnabled = flagEnabled('feature.globalSearch');

  const [notifOpen, setNotifOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [pushPerm, setPushPerm] = useState<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'denied'
  );

  const enablePush = async () => {
    // On iPhone/iPad, web push ONLY works from an installed Home-Screen app.
    // Trying to subscribe in a Safari tab fails silently, so guide them instead.
    if (isIOSDevice() && !isStandalonePWA()) {
      toast.info('On iPhone: tap Share → "Add to Home Screen", open GFix from the icon, then enable notifications here.');
      return;
    }
    try {
      const { permission, subscribed } = await ensurePushSubscribed();
      setPushPerm(permission);
      if (permission === 'denied') {
        toast.error('Notifications are blocked — enable them in your device/browser settings.');
      } else if (subscribed) {
        toast.success('Push notifications enabled on this device.');
      } else {
        toast.error('Could not register for push. On iPhone, make sure you opened the app from the Home-Screen icon.');
      }
    } catch (err: any) {
      toast.error('Push setup failed: ' + (err?.message || 'unknown error'));
    }
  };

  const themeIcons = { light: Sun, dark: Moon, system: Monitor } as const;
  const ThemeIcon = themeIcons[theme];

  // Optimistic: wipe the list instantly, fire the API in the background,
  // roll back if it fails. Previously waited on API + refetch before UI updated.
  const clearAllMutation = useMutation({
    mutationFn: notificationsApi.clearAll,
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ['notifications'] });
      const prev = queryClient.getQueryData(['notifications']);
      queryClient.setQueryData(['notifications'], { data: [], unreadCount: 0, meta: { totalPages: 0 } });
      setNotifOpen(false);
      toast.success('All notifications cleared.');
      return { prev };
    },
    onError: (_err, _v, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(['notifications'], ctx.prev);
      toast.error('Failed to clear notifications — restored.');
    },
  });

  const notifRef = useRef<HTMLDivElement>(null);
  const avatarRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on outside click
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (avatarRef.current && !avatarRef.current.contains(e.target as Node)) setAvatarOpen(false);
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Close dropdowns on route change
  useEffect(() => { setNotifOpen(false); setAvatarOpen(false); }, [location.pathname]);

  const handleNotifClick = (n: AppNotification) => {
    if (!n.readAt) markAsRead(n.id);
    setNotifOpen(false);
    if (n.linkPath) navigate(n.linkPath);
  };

  const handleLogout = () => {
    toast.info('Signed out.');
    logout();
    navigate('/login');
  };

  // Derive breadcrumb parent from path segments if not passed
  const segments = location.pathname.split('/').filter(Boolean);
  const derivedParent = parent ?? (segments.length > 2 ? ROUTE_TITLES[segments[1]] : undefined);

  const profilePath = '/team/profile';

  return (
    <header className="topbar">
      {/* ── Left: title / breadcrumb area (removed page/module titles) ── */}
      <div className="topbar__title-area">
      </div>


      {/*
        Center: search. A button dressed as an input rather than a real one.
        The command palette already owns the query, the debounce, the role
        scoping and the results; duplicating any of that here would give the
        portal two search implementations to keep in step. This is the visible
        entry point people were missing, since Ctrl+K is undiscoverable.
      */}
      {searchEnabled && (
      <button
        type="button"
        className="topbar__search"
        aria-label="Search the portal"
        aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
        onClick={() => window.dispatchEvent(new CustomEvent('palette:open'))}
      >
        <span className="topbar__search-icon"><Search size={14} /></span>
        <span className="topbar__search-placeholder">Search tasks, projects, people…</span>
        <span className="topbar__search-kbd">{isMac ? '⌘K' : 'Ctrl K'}</span>
      </button>
      )}

      {/* ── Right: actions ── */}
      <div className="topbar__actions">
        {/* Theme toggle */}
        <button className="topbar__icon-btn" onClick={cycleTheme} title={`Theme: ${theme}`} aria-label={`Theme: ${theme}. Click to change.`}>
          <ThemeIcon size={18} />
        </button>

        {/* Notification bell */}
        <div ref={notifRef} style={{ position: 'relative' }}>
          <button
            className="topbar__icon-btn"
            onClick={() => { setNotifOpen(v => !v); setAvatarOpen(false); }}
            title="Notifications"
            aria-label="Notifications"
          >
            <Bell size={18} />
            {unreadCount > 0 && <span className="topbar__notif-dot" />}
          </button>

          {notifOpen && (
            <div className="topbar__dropdown">
              <div className="topbar__dropdown-header">
                <span className="topbar__dropdown-title">Notifications</span>
                <div className="topbar__dropdown-header-actions">
                  {unreadCount > 0 && (
                    <button
                      className="topbar__dropdown-mark-all"
                      onClick={() => { markAllAsRead(); toast.success('All notifications marked as read.'); }}
                    >
                      Mark all read
                    </button>
                  )}
                  {notifications.length > 0 && (
                    <button
                      className="topbar__dropdown-clear-all"
                      onClick={() => clearAllMutation.mutate()}
                    >
                      Clear all
                    </button>
                  )}
                </div>
              </div>
              {isPushSupported() && pushPerm !== 'granted' && (
                <button
                  onClick={enablePush}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                    padding: '10px 16px', border: 'none', borderBottom: '1px solid var(--border)',
                    background: 'var(--accent-muted)', color: 'var(--accent)', cursor: 'pointer',
                    fontSize: 12.5, fontWeight: 600, fontFamily: 'var(--font-sans)', textAlign: 'left',
                  }}
                >
                  <BellRing size={14} />
                  Enable push notifications on this device
                </button>
              )}
              <div className="topbar__notif-list">
                {isLoading && <div className="topbar__notif-empty">Loading…</div>}
                {!isLoading && notifications.length === 0 && (
                  <div className="topbar__notif-empty">
                    <CheckCircle2 size={40} style={{ opacity: 0.3, marginBottom: 12 }} />
                    <p>All caught up!</p>
                  </div>
                )}
                {notifications.slice(0, 20).map((n) => (
                  <button
                    key={n.id}
                    className={`topbar__notif-item${!n.readAt ? ' topbar__notif-item--unread' : ''}`}
                    onClick={() => handleNotifClick(n)}
                  >
                    <span className="topbar__notif-icon"><NotifIcon type={n.type} /></span>
                    <span className="topbar__notif-text">
                      <span className="topbar__notif-title">{n.title}</span>
                      <span className="topbar__notif-body">{n.body}</span>
                      <span className="topbar__notif-time">{relativeTime(n.createdAt)}</span>
                    </span>
                  </button>
                ))}
              </div>
              <div className="topbar__dropdown-footer">
                <button className="topbar__dropdown-footer-btn" onClick={() => { setNotifOpen(false); navigate('/notifications'); }}>
                  View all notifications
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Avatar / user menu */}
        <div ref={avatarRef} style={{ position: 'relative' }}>
          <button
            className="topbar__icon-btn"
            onClick={() => { setAvatarOpen(v => !v); setNotifOpen(false); }}
            title={user?.name ?? 'Account'}
          >
            <GAvatar src={user?.avatarUrl} name={user?.name} size="xs" />
          </button>

          {avatarOpen && (
            <div className="topbar__avatar-menu">
              {profilePath ? (
                <NavLink to={profilePath} className="topbar__avatar-menu-item" onClick={() => setAvatarOpen(false)}>
                  <User size={14} />
                  My Profile
                </NavLink>
              ) : (
                <button className="topbar__avatar-menu-item" disabled style={{ opacity: 0.4, cursor: 'default' }}>
                  <User size={14} />
                  My Profile
                </button>
              )}
              <div className="topbar__avatar-menu-sep" />
              <button className="topbar__avatar-menu-item topbar__avatar-menu-item--danger" onClick={handleLogout}>
                <LogOut size={14} />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
