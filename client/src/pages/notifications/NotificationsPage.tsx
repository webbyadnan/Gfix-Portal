import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, ClipboardList, Megaphone, Star, MessageCircle, CheckCircle2, ChevronLeft, ChevronRight, CheckCheck, Trash2 } from 'lucide-react';
import { notificationsApi, type AppNotification, type NotificationType } from '../../api/notifications';
import { useAuth } from '../../hooks/useAuth';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { useToast } from '../../components/ui/Toast';
import '../phase6.css';
import './notifications.css';

function NotifIcon({ type }: { type: NotificationType }) {
  const p = { size: 16 };
  switch (type) {
    case 'TASK_ASSIGNED':  return <ClipboardList {...p} />;
    case 'ANNOUNCEMENT':   return <Megaphone {...p} />;
    case 'REVIEW':         return <Star {...p} />;
    case 'CHAT_MESSAGE':   return <MessageCircle {...p} />;
    default:               return <Bell {...p} />;
  }
}

function relativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export default function NotificationsPage() {
  const { token } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['notifications', 'all', page],
    queryFn: () => notificationsApi.getAll(page),
    enabled: !!token,
    staleTime: 15_000,
  });

  // All three mutations patch the cache optimistically for instant feedback and
  // roll back if the server rejects. This is the "why does clear/read-all feel
  // slow" fix — previously each action waited on an API round-trip plus a full
  // refetch before anything visually happened.
  type Page = { data: AppNotification[]; unreadCount: number; meta?: unknown };
  const patchBoth = (patcher: (p: Page) => Page) => {
    for (const key of [['notifications'], ['notifications', 'all', page]] as const) {
      queryClient.setQueryData<Page>(key as any, (old) => (old ? patcher(old) : old));
    }
  };

  const markAsReadMutation = useMutation({
    mutationFn: notificationsApi.markAsRead,
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: ['notifications'] });
      const snapshots = [
        [['notifications'], queryClient.getQueryData(['notifications'])],
        [['notifications', 'all', page], queryClient.getQueryData(['notifications', 'all', page])],
      ] as const;
      const nowIso = new Date().toISOString();
      patchBoth((p) => ({
        ...p,
        unreadCount: Math.max(0, (p.unreadCount ?? 0) - (p.data.some((n) => n.id === id && !n.readAt) ? 1 : 0)),
        data: p.data.map((n) => (n.id === id ? { ...n, readAt: n.readAt ?? nowIso } : n)),
      }));
      return { snapshots };
    },
    onError: (_e, _v, ctx) => {
      ctx?.snapshots.forEach(([k, v]) => queryClient.setQueryData(k as any, v));
    },
  });

  const markAllAsReadMutation = useMutation({
    mutationFn: notificationsApi.markAllAsRead,
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ['notifications'] });
      const snapshots = [
        [['notifications'], queryClient.getQueryData(['notifications'])],
        [['notifications', 'all', page], queryClient.getQueryData(['notifications', 'all', page])],
      ] as const;
      const nowIso = new Date().toISOString();
      patchBoth((p) => ({ ...p, unreadCount: 0, data: p.data.map((n) => (n.readAt ? n : { ...n, readAt: nowIso })) }));
      toast.success('All notifications marked as read.');
      return { snapshots };
    },
    onError: (_e, _v, ctx) => {
      ctx?.snapshots.forEach(([k, v]) => queryClient.setQueryData(k as any, v));
      toast.error('Failed to mark all as read — restored.');
    },
  });

  const clearAllMutation = useMutation({
    mutationFn: notificationsApi.clearAll,
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ['notifications'] });
      const snapshots = [
        [['notifications'], queryClient.getQueryData(['notifications'])],
        [['notifications', 'all', page], queryClient.getQueryData(['notifications', 'all', page])],
      ] as const;
      patchBoth(() => ({ data: [], unreadCount: 0, meta: { totalPages: 0 } }));
      toast.success('All notifications cleared.');
      return { snapshots };
    },
    onError: (_e, _v, ctx) => {
      ctx?.snapshots.forEach(([k, v]) => queryClient.setQueryData(k as any, v));
      toast.error('Failed to clear — restored.');
    },
  });

  const handleNotifClick = (n: AppNotification) => {
    if (!n.readAt) markAsReadMutation.mutate(n.id);
    if (n.linkPath) navigate(n.linkPath);
  };

  const notifications = data?.data ?? [];
  const meta = data?.meta;

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Notifications" />
        <main className="page-area">
          <div className="p6-page" style={{ alignItems: 'center' }}>
            <div className="p6-header" style={{ maxWidth: 640, width: '100%' }}>
              <div className="p6-header__left">
                <h1>Notifications</h1>
                <p>Stay up to date with your latest activity</p>
              </div>
              <div className="notif-page__header-actions">
                {notifications.some(n => !n.readAt) && (
                  <button className="notif-page__mark-all" onClick={() => markAllAsReadMutation.mutate()}>
                    <CheckCheck size={14} />
                    Mark all read
                  </button>
                )}
                <button onClick={() => clearAllMutation.mutate()} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--danger)', background: 'var(--danger-muted)', border: '1px solid var(--danger)', borderRadius: 6, padding: '6px 14px', cursor: 'pointer', fontFamily: 'var(--font-sans)' }}>
                  Clear all
                </button>
              </div>
            </div>

            <div className="notif-page__list">
              {isLoading && (
                <div className="notif-page__empty">Loading notifications…</div>
              )}
              {!isLoading && notifications.length === 0 && (
                <div className="notif-page__empty">
                  <CheckCircle2 size={40} style={{ opacity: 0.3, marginBottom: 12 }} />
                  <p>All caught up!</p>
                </div>
              )}
              {notifications.map((n) => (
                <button
                  key={n.id}
                  className={`notif-page__item${!n.readAt ? ' notif-page__item--unread' : ''}`}
                  onClick={() => handleNotifClick(n)}
                >
                  <span className="notif-page__item-icon"><NotifIcon type={n.type} /></span>
                  <span className="notif-page__item-text">
                    <span className="notif-page__item-title">{n.title}</span>
                    <span className="notif-page__item-body">{n.body}</span>
                    <span className="notif-page__item-time" title={formatDate(n.createdAt)}>{relativeTime(n.createdAt)}</span>
                  </span>
                </button>
              ))}
            </div>

            {meta && meta.totalPages > 1 && (
              <div className="notif-page__pagination">
                <button
                  className="notif-page__page-btn"
                  disabled={page <= 1}
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={14} />
                  Previous
                </button>
                <span className="notif-page__page-info">
                  Page {meta.page} of {meta.totalPages}
                </span>
                <button
                  className="notif-page__page-btn"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage(p => Math.min(meta.totalPages, p + 1))}
                >
                  Next
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
