import { useState, useEffect } from 'react';
import type { ReactNode, CSSProperties } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { motion } from 'framer-motion';
import {
  Camera, Loader2, Bell, BellOff, Shield, Building2, Users, CalendarDays,
  Trophy, CheckCircle2, ListTodo, AlertTriangle, KeyRound, Mail, Sparkles,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAppMutation } from '../../hooks/useAppMutation';
import { profileApi } from '../../api/profile';
import { pointsApi } from '../../api/points';
import type { PointsSummary } from '../../api/points';
import { tasksApi } from '../../api/tasks';
import { departmentsApi } from '../../api/departments';
import type { MyDepartmentInfo } from '../../api/departments';
import type { TaskCounts } from '../../types';
import { apiClient } from '../../api/client';
import { GAvatar } from '../../components/ui/GAvatar';
import { InstallAppButton, EnableNotificationsButton } from '../../components/pwa/InstallApp';
import { useMotion, fadeUp, stagger } from '../../lib/motion';
import PageShell from '../../components/layout/PageShell';
import '../phase6.css';
import '../profile.css';

/* ── Small presentational pieces ─────────────────────────── */

function StatTile({ label, value, meta, icon: Icon, color, bgVariant }: {
  label: string; value: string | number | undefined; meta?: string;
  icon: LucideIcon; color: string; bgVariant: string;
}) {
  const { variants } = useMotion(fadeUp);
  return (
    <motion.div
      variants={variants}
      whileHover={{ y: -4, transition: { duration: 0.2 } }}
      className="relative overflow-hidden p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] hover:border-[var(--border-bright)] shadow-sm hover:shadow-md transition-all group cursor-default flex flex-col gap-3"
    >
      <div className={`absolute -right-6 -top-6 w-24 h-24 rounded-full blur-2xl opacity-20 group-hover:opacity-40 transition-opacity ${bgVariant}`} />

      <div className="flex items-start justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">{label}</span>
        <div className="p-2 rounded-xl bg-[var(--bg-surface-2)] shadow-inner border border-[var(--border-subtle)] group-hover:scale-110 transition-transform">
          <Icon size={18} style={{ color }} />
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-3xl font-black text-[var(--text-primary)] tracking-tight">{value ?? '—'}</span>
        {meta && <span className="text-[11px] font-medium text-[var(--text-tertiary)]">{meta}</span>}
      </div>
    </motion.div>
  );
}

function SectionCard({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  const { variants } = useMotion(fadeUp);
  return (
    <motion.section
      className="gfix-profile-card"
      variants={variants}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.2 }}
    >
      <header className="gfix-profile-card__head">
        <span className="gfix-profile-card__icon">{icon}</span>
        <h3>{title}</h3>
      </header>
      <div className="gfix-profile-card__body">{children}</div>
    </motion.section>
  );
}

function FieldLabel({ children }: { children: ReactNode }) {
  return <span className="gfix-profile-field__label">{children}</span>;
}

/* ── Page ────────────────────────────────────────────────── */

export default function TeamProfile() {
  const { user, login } = useAuth();
  const [name, setName]            = useState('');
  const [savedName, setSavedName]  = useState('');
  const [email, setEmail]          = useState('');
  const [savedEmail, setSavedEmail] = useState('');
  const [avatarUrl, setAvatarUrl]  = useState('');
  const [uploading, setUploading]  = useState(false);
  const [notificationsOn, setNotificationsOn] = useState(true);

  // Live activity + meta
  const [stats, setStats] = useState<PointsSummary | null>(null);
  const [counts, setCounts] = useState<TaskCounts | null>(null);
  const [dept, setDept] = useState<MyDepartmentInfo | null>(null);
  const [joinedAt, setJoinedAt] = useState('');

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    if (user) { setName(user.name); setSavedName(user.name); setEmail(user.email); setSavedEmail(user.email); setAvatarUrl(user.avatarUrl ?? ''); setNotificationsOn(user.notificationsEnabled !== false); }
  }, [user]);

  useEffect(() => {
    let alive = true;
    pointsApi.getMySummary().then((s) => { if (alive) setStats(s); }).catch(() => {});
    tasksApi.getMyTasks({ pageSize: 1 }).then((r) => { if (alive) setCounts(r.counts ?? null); }).catch(() => {});
    departmentsApi.getMyDepartment().then((d) => { if (alive) setDept(d); }).catch(() => {});
    profileApi.getMyProfile().then((p) => { if (alive) setJoinedAt((p as { createdAt?: string } | undefined)?.createdAt ?? ''); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const avatarMutation = useAppMutation({
    mutationFn: (url: string) => profileApi.updateMyProfile({ avatarUrl: url }),
    successMessage: 'Profile picture updated!',
    onSuccess: () => { if (user) login(localStorage.getItem('gfix_token')!, { ...user, avatarUrl }); },
  });

  const nameMutation = useAppMutation({
    mutationFn: (newName: string) => profileApi.updateMyProfile({ name: newName }),
    successMessage: 'Name updated!',
    onSuccess: (_, newName) => {
      setSavedName(newName);
      if (user) login(localStorage.getItem('gfix_token')!, { ...user, name: newName });
    },
  });

  const emailMutation = useAppMutation({
    mutationFn: (newEmail: string) => profileApi.updateMyProfile({ email: newEmail }),
    successMessage: 'Email updated!',
    onSuccess: (_, newEmail) => {
      setSavedEmail(newEmail);
      if (user) login(localStorage.getItem('gfix_token')!, { ...user, email: newEmail });
    },
  });

  const notificationsMutation = useAppMutation({
    mutationFn: (enabled: boolean) => profileApi.updateMyProfile({ notificationsEnabled: enabled }),
    successMessage: (_data: unknown, enabled: boolean) => enabled ? 'Notifications enabled' : 'Notifications disabled',
    onSuccess: (_, enabled) => {
      setNotificationsOn(enabled);
      if (user) login(localStorage.getItem('gfix_token')!, { ...user, notificationsEnabled: enabled } as any);
    },
  });

  const passwordMutation = useAppMutation({
    mutationFn: () => profileApi.changePassword({ currentPassword, newPassword }),
    successMessage: 'Password changed successfully!',
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    },
  });

  const nameDirty = name.trim() !== savedName && name.trim().length > 0;
  const openTasks = counts ? Math.max(0, counts.all - counts.done - (counts.cancelled ?? 0)) : undefined;
  const joinedLabel = joinedAt ? new Date(joinedAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : '';
  const coverColor = dept?.departmentColor || 'var(--accent)';

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData(); form.append('file', file);
      const { data } = await apiClient.post<{ url: string }>('/api/upload', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      setAvatarUrl(data.url);
      avatarMutation.mutate(data.url);
    } finally { setUploading(false); }
  };

  const { variants: heroVariants } = useMotion(fadeUp);
  const { variants: staggerVariants } = useMotion(stagger(0.06, 0.3));

  return (
    <PageShell title="My Profile">
      <div className="p6-page gfix-profile">
        <div className="p6-header">
          <div className="p6-header__left"><h1>My Profile</h1><p>View and update your profile</p></div>
        </div>

        {/* Cover hero */}
        <motion.div className="gfix-profile__hero" variants={heroVariants} initial="hidden" animate="visible">
          <div className="gfix-profile__cover" style={{ '--gfix-cover': coverColor } as CSSProperties} />

          <div className="gfix-profile__identity">
            <div className="gfix-profile__avatar-wrap">
              <GAvatar size="3xl" src={avatarUrl} name={name} />
              <label className="gfix-profile__avatar-edit" title="Change photo">
                {uploading ? <Loader2 size={20} className="animate-spin" /> : <Camera size={20} />}
                <input type="file" accept="image/*" hidden onChange={handleAvatarUpload} />
              </label>
            </div>

            <div className="gfix-profile__who">
              <h2 className="gfix-profile__name">{name}</h2>
              <div className="gfix-profile__pills">
                <span className="gfix-profile-pill gfix-profile-pill--role"><Shield size={12} />{user?.role}</span>
                {dept?.departmentName && <span className="gfix-profile-pill gfix-profile-pill--dept"><Building2 size={12} />{dept.departmentName}</span>}
                {dept && dept.memberCount > 0 && <span className="gfix-profile-pill gfix-profile-pill--muted"><Users size={12} />{dept.memberCount} members</span>}
              </div>
              <div className="gfix-profile__email">{email}</div>
            </div>

            {joinedLabel && (
              <div className="gfix-profile__since">
                <CalendarDays size={14} />
                <span>Joined {joinedLabel}</span>
              </div>
            )}
          </div>
        </motion.div>

        {/* Activity stats */}
        <motion.div className="gfix-profile__stats" variants={staggerVariants} initial="hidden" animate="visible">
          <StatTile label="Points this week" value={stats?.weeklyPoints} meta={stats ? 'Current week' : undefined} icon={Trophy} color="#3b82f6" bgVariant="bg-blue-500" />
          <StatTile label="Tasks done this week" value={stats?.tasksCompleted} meta={stats && stats.tasksCompleted > 0 ? 'Well done' : 'Keep it up!'} icon={CheckCircle2} color="#22c55e" bgVariant="bg-green-500" />
          <StatTile label="Open tasks" value={openTasks} meta={counts ? 'In your queue' : undefined} icon={ListTodo} color="#eab308" bgVariant="bg-yellow-500" />
          <StatTile label="Overdue" value={counts?.overdue} meta={counts && counts.overdue > 0 ? 'Needs attention' : 'All caught up'} icon={AlertTriangle} color="#ef4444" bgVariant="bg-red-500" />
        </motion.div>

        {/* Two-column body */}
        <div className="gfix-profile__grid">
          <div className="gfix-profile__col">
            {/* Account info */}
            <SectionCard icon={<Mail size={14} />} title="Account info">
              <div className="gfix-profile-field">
                <FieldLabel>Full name</FieldLabel>
                <div className="gfix-profile-field__row">
                  <input className="gfix-profile-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
                  {nameDirty && (
                    <button className="gbtn gbtn--md gbtn--primary" style={{ whiteSpace: 'nowrap' }} onClick={() => nameMutation.mutate(name.trim())} disabled={nameMutation.isPending}>
                      {nameMutation.isPending ? 'Saving…' : 'Save'}
                    </button>
                  )}
                </div>
              </div>

              <div className="gfix-profile-field">
                <FieldLabel>Email address</FieldLabel>
                {user?.role === 'CEO' ? (
                  <div className="gfix-profile-field__row">
                    <input className="gfix-profile-input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" />
                    {email.trim() !== savedEmail && email.trim().length > 0 && (
                      <button className="gbtn gbtn--md gbtn--primary" style={{ whiteSpace: 'nowrap' }} onClick={() => emailMutation.mutate(email.trim())} disabled={emailMutation.isPending}>
                        {emailMutation.isPending ? 'Saving…' : 'Save'}
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="gfix-profile-field__row">
                      <input className="gfix-profile-input" value={email} readOnly disabled placeholder="Email address" />
                    </div>
                    <p className="gfix-profile-hint">Contact your admin to update your email.</p>
                  </>
                )}
              </div>
            </SectionCard>

            {/* Notifications */}
            <SectionCard icon={notificationsOn ? <Bell size={14} /> : <BellOff size={14} />} title="Notifications">
              <div className="gfix-profile-switch-row">
                <div className="gfix-profile-switch__label">
                  {notificationsOn
                    ? <Bell size={18} className="gfix-profile-switch__icon" />
                    : <BellOff size={18} className="gfix-profile-switch__icon gfix-profile-switch__icon--off" />
                  }
                  <div className="gfix-profile-switch__text">
                    <strong>{notificationsOn ? 'Notifications on' : 'Notifications off'}</strong>
                    <span>{notificationsOn ? 'You will receive push notifications' : 'Push notifications are paused'}</span>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={notificationsOn}
                  data-on={notificationsOn}
                  disabled={notificationsMutation.isPending}
                  onClick={() => notificationsMutation.mutate(!notificationsOn)}
                  className="gfix-profile-switch"
                >
                  <span className="gfix-profile-switch__thumb" />
                </button>
              </div>
            </SectionCard>

            {/* App */}
            <SectionCard icon={<Sparkles size={14} />} title="App">
              <p className="gfix-profile-hint">
                Install GFix Portal for a full-screen app and push notifications that arrive even when it's closed.
                On iPhone you must install to the Home Screen first, then open it from the icon to enable notifications.
              </p>
              <div className="gfix-profile-app-actions">
                <InstallAppButton />
                <EnableNotificationsButton />
              </div>
            </SectionCard>
          </div>

          <div className="gfix-profile__col">
            {/* Security */}
            <SectionCard icon={<KeyRound size={14} />} title="Security">
              <div className="gfix-profile-field">
                <FieldLabel>Current password</FieldLabel>
                <div className="gfix-profile-field__row">
                  <input type="password" className="gfix-profile-input" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="Current password" autoComplete="current-password" />
                </div>
              </div>
              <div className="gfix-profile-field">
                <FieldLabel>New password</FieldLabel>
                <div className="gfix-profile-field__row">
                  <input type="password" className="gfix-profile-input" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password" autoComplete="new-password" />
                </div>
              </div>
              <div className="gfix-profile-field">
                <FieldLabel>Confirm new password</FieldLabel>
                <div className="gfix-profile-field__row">
                  <input type="password" className="gfix-profile-input" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Confirm new password" autoComplete="new-password" />
                  {currentPassword && newPassword && confirmPassword && (
                    <button
                      className="gbtn gbtn--md gbtn--primary"
                      style={{ whiteSpace: 'nowrap' }}
                      onClick={() => {
                        if (newPassword !== confirmPassword) {
                          alert('New passwords do not match');
                          return;
                        }
                        passwordMutation.mutate();
                      }}
                      disabled={passwordMutation.isPending}
                    >
                      {passwordMutation.isPending ? 'Updating…' : 'Update'}
                    </button>
                  )}
                </div>
              </div>
              <p className="gfix-profile-hint">
                Password must be at least 8 characters and contain an uppercase letter, a lowercase letter, a number, and a special character.
              </p>
            </SectionCard>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
