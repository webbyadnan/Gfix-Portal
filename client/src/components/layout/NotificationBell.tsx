import { useState, useRef, useEffect } from 'react';
import { Bell, CheckCircle2, ClipboardList, Megaphone, Star, MessageCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../../hooks/useNotifications';
import { useToast } from '../../components/ui/Toast';
import type { AppNotification, NotificationType } from '../../api/notifications';
import './NotificationBell.css';

function relativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function NotificationIcon({ type }: { type: NotificationType }) {
  const props = { size: 16, strokeWidth: 2 };
  switch (type) {
    case 'TASK_ASSIGNED': return <ClipboardList {...props} />;
    case 'ANNOUNCEMENT': return <Megaphone {...props} />;
    case 'REVIEW': return <Star {...props} />;
    case 'CHAT_MESSAGE': return <MessageCircle {...props} />;
    default: return <Bell {...props} />;
  }
}

export default function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { notifications, unreadCount, isLoading, markAsRead, markAllAsRead } = useNotifications();
  const toast = useToast();

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const handleClick = (n: AppNotification) => {
    if (!n.readAt) markAsRead(n.id);
    setOpen(false);
    if (n.linkPath) navigate(n.linkPath);
  };

  return (
    <div className="notif-bell" ref={ref}>
      <button
        type="button"
        className="notif-bell__btn"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        title="Notifications"
      >
        <Bell size={18} />
        {unreadCount > 0 && (
          <span className="notif-bell__badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
        )}
      </button>

      {open && (
        <div className="notif-bell__dropdown">
          <div className="notif-bell__header">
            <span className="notif-bell__title">Notifications</span>
            {unreadCount > 0 && (
              <button type="button" className="notif-bell__mark-all" onClick={() => { markAllAsRead(); toast.success('All notifications marked as read.'); }}>
                Mark all read
              </button>
            )}
          </div>
          <div className="notif-bell__list">
            {isLoading && <div className="notif-bell__empty">Loading…</div>}
            {!isLoading && notifications.length === 0 && (
              <div className="notif-bell__empty">
                <CheckCircle2 size={32} opacity={0.4} />
                <p>All caught up!</p>
              </div>
            )}
            {notifications.map((n) => (
              <button
                key={n.id}
                type="button"
                className={`notif-bell__item ${!n.readAt ? 'notif-bell__item--unread' : ''}`}
                onClick={() => handleClick(n)}
              >
                <span className="notif-bell__item-icon">
                  <NotificationIcon type={n.type} />
                </span>
                <span className="notif-bell__item-text">
                  <strong>{n.title}</strong>
                  <span>{n.body}</span>
                  <time>{relativeTime(n.createdAt)}</time>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
