import { useNavigate } from 'react-router-dom';
import {
  ClipboardList, Megaphone, Star, MessageCircle, Bell,
} from 'lucide-react';
import { useNotifications } from '../../hooks/useNotifications';
import type { AppNotification, NotificationType } from '../../api/notifications';
import './ActivityFeed.css';

function relativeTime(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function ActivityIcon({ type }: { type: NotificationType }) {
  const props = { size: 14, strokeWidth: 2 };
  switch (type) {
    case 'TASK_ASSIGNED': return <ClipboardList {...props} />;
    case 'ANNOUNCEMENT': return <Megaphone {...props} />;
    case 'REVIEW': return <Star {...props} />;
    case 'CHAT_MESSAGE': return <MessageCircle {...props} />;
    default: return <Bell {...props} />;
  }
}

function ActivityItem({
  item,
  onClick,
}: {
  item: AppNotification;
  onClick: () => void;
}) {
  return (
    <button type="button" className={`activity-item ${!item.readAt ? 'activity-item--unread' : ''}`} onClick={onClick}>
      <span className={`activity-item__icon activity-item__icon--${item.type.toLowerCase()}`}>
        <ActivityIcon type={item.type} />
      </span>
      <span className="activity-item__body">
        <strong>{item.title}</strong>
        <span>{item.body}</span>
      </span>
      <time className="activity-item__time">{relativeTime(item.createdAt)}</time>
    </button>
  );
}

export default function ActivityFeed({ limit = 8 }: { limit?: number }) {
  const navigate = useNavigate();
  const { notifications, isLoading, markAsRead } = useNotifications();
  const items = notifications.slice(0, limit);

  const handleClick = (item: AppNotification) => {
    if (!item.readAt) markAsRead(item.id);
    if (item.linkPath) navigate(item.linkPath);
  };

  return (
    <section className="card activity-feed">
      <div className="activity-feed__header">
        <h2 className="section-title">Recent Activity</h2>
        <span className="activity-feed__live">Live</span>
      </div>

      {isLoading && <p className="activity-feed__empty">Loading activity…</p>}

      {!isLoading && items.length === 0 && (
        <div className="activity-feed__empty">
          <Bell size={28} opacity={0.3} />
          <p>No recent activity yet.</p>
        </div>
      )}

      {!isLoading && items.length > 0 && (
        <div className="activity-feed__list">
          {items.map((item) => (
            <ActivityItem key={item.id} item={item} onClick={() => handleClick(item)} />
          ))}
        </div>
      )}
    </section>
  );
}

export function ActivityFeedCompact() {
  return (
    <div className="activity-feed-compact">
      <ActivityFeed limit={5} />
    </div>
  );
}
