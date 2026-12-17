import { useState, useEffect } from 'react';
import type { ReactNode, CSSProperties } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { motion } from 'framer-motion';
import {
  Camera, Loader2, Bell, BellOff, Shield, Building2, Users, CalendarDays,
  Trophy, CheckCircle2, ListTodo, AlertTriangle, KeyRound, Mail, Sparkles,
  ChevronRight, User, Lock, Info, Pencil, Check, X, Clock,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAppMutation } from '../../hooks/useAppMutation';
import { profileApi } from '../../api/profile';
import { UISound } from '../../lib/animatedUi';
import { pointsApi } from '../../api/points';
import type { PointsSummary } from '../../api/points';
import { tasksApi } from '../../api/tasks';
import { departmentsApi } from '../../api/departments';
import type { MyDepartmentInfo } from '../../api/departments';
import type { TaskCounts } from '../../types';
import { apiClient } from '../../api/client';
import { GAvatar } from '../../components/ui/GAvatar';
import { roleLabel } from '../../lib/roleLabel';
import { InstallAppButton, EnableNotificationsButton } from '../../components/pwa/InstallApp';
import { useMotion, fadeUp, stagger } from '../../lib/motion';
import { setTimeFormatPreference, type TimeFormatPreference } from '../../lib/timeFormat';
import PageShell from '../../components/layout/PageShell';
import '../phase6.css';
import '../profile.css';

/* -- Small presentational pieces --------------------------- */

function StatTile({ label, value, meta, icon: Icon, color }: {
  label: string; value: string | number | undefined; meta?: string;
  icon: LucideIcon; color: string;
}) {
  const { variants } = useMotion(fadeUp);
  return (
    <motion.div variants={variants} className="gfix-stat-tile">
      <div className="gfix-stat-tile__icon" style={{ color, background: `color-mix(in srgb, ${color} 15%, transparent)` }}>
        <Icon size={22} />
      </div>
      <div className="gfix-stat-tile__content">
        <span className="gfix-stat-tile__label">{label}</span>
        <div className="gfix-stat-tile__row">
          <span className="gfix-stat-tile__value">{value ?? '0'}</span>
          <ChevronRight size={16} className="gfix-stat-tile__arrow" />
        </div>
        <span className="gfix-stat-tile__meta">{meta}</span>
      </div>
    </motion.div>
  );
}

function SectionCard({ icon, title, children, action }: { icon: ReactNode; title: string; children: ReactNode; action?: ReactNode }) {
  const { variants } = useMotion(fadeUp);
  return (
    <motion.section className="gfix-profile-card" variants={variants} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.2 }}>
      <header className="gfix-profile-card__head">
        <span className="gfix-profile-card__icon">{icon}</span>
        <h3>{title}</h3>
        {action && <div className="gfix-profile-card__action">{action}</div>}
      </header>
      <div className="gfix-profile-card__body">{children}</div>
    </motion.section>
  );
}

/* -- Page -------------------------------------------------- */

export default function TeamProfile() {
  const { user, token, login } = useAuth();
  const [name, setName]            = useState('');
  const [savedName, setSavedName]  = useState('');
  const [email, setEmail]          = useState('');
  const [savedEmail, setSavedEmail] = useState('');
  const [avatarUrl, setAvatarUrl]  = useState('');
  const [uploading, setUploading]  = useState(false);
  const [notificationsOn, setNotificationsOn] = useState(true);
  const [timeFormat, setTimeFormat] = useState<TimeFormatPreference>('auto');

  const [stats, setStats] = useState<PointsSummary | null>(null);
  const [counts, setCounts] = useState<TaskCounts | null>(null);
  const [dept, setDept] = useState<MyDepartmentInfo | null>(null);
  const [joinedAt, setJoinedAt] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [editingAccount, setEditingAccount] = useState(false);

  useEffect(() => {
    if (user) { setName(user.name); setSavedName(user.name); setEmail(user.email); setSavedEmail(user.email); setAvatarUrl(user.avatarUrl ?? ''); setNotificationsOn(user.notificationsEnabled !== false); setTimeFormat(user.timeFormat === '12' || user.timeFormat === '24' ? user.timeFormat : 'auto'); }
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
      UISound.save();
      setSavedName(newName);
      if (user) login(localStorage.getItem('gfix_token')!, { ...user, name: newName });
    },
  });

  const emailMutation = useAppMutation({
    mutationFn: (newEmail: string) => profileApi.updateMyProfile({ email: newEmail }),
    successMessage: 'Email updated!',
    onSuccess: (_, newEmail) => {
      UISound.save();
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

  const timeFormatMutation = useAppMutation({
    mutationFn: (value: TimeFormatPreference) => profileApi.updateMyProfile({ timeFormat: value }),
    successMessage: 'Time format updated!',
    onSuccess: (_, value) => {
      setTimeFormat(value);
      setTimeFormatPreference(value);
      if (user && token) login(token, { ...user, timeFormat: value });
    },
  });

  const passwordMutation = useAppMutation({
    mutationFn: () => profileApi.changePassword({ currentPassword, newPassword }),
    successMessage: 'Password changed successfully!',
    onSuccess: () => { UISound.save(); setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); },
  });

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
      <div className="gfix-profile">
        {/* Hero banner */}
        <motion.div className="gfix-profile__hero" variants={heroVariants} initial="hidden" animate="visible">
          <div className="gfix-profile__cover" style={{ '--gfix-cover': coverColor } as CSSProperties} />

          <div className="gfix-profile__hero-content">
            <div className="gfix-profile__avatar-wrap">
              <span className="gfix-profile__avatar-ring">
                <GAvatar size="3xl" src={avatarUrl} name={name} />
              </span>
              <label className="gfix-profile__avatar-edit" title="Change photo">
                {uploading ? <Loader2 size={20} className="animate-spin" /> : <Camera size={20} />}
                <input type="file" accept="image/*" hidden onChange={handleAvatarUpload} />
              </label>
            </div>

            <div className="gfix-profile__info">
              <h2 className="gfix-profile__name">{name}</h2>
              <div className="gfix-profile__title">{roleLabel(user)}{dept?.departmentName ? ` \u00b7 ${dept.departmentName}` : ''}</div>
              <div className="gfix-profile__pills">
                <span className="gfix-profile-pill gfix-profile-pill--team"><Users size={12} /> {user?.isCoLeader && user?.role === 'TEAM' ? 'Co-Leader' : 'Team'}</span>
                {dept?.departmentName && <span className="gfix-profile-pill gfix-profile-pill--dept"><Building2 size={12} /> {dept.departmentName}</span>}
              </div>
              <div className="gfix-profile__meta-row">
                <span className="gfix-profile__meta-item"><Mail size={14} /> {email}</span>
                {joinedLabel && <span className="gfix-profile__meta-item"><CalendarDays size={14} /> Joined {joinedLabel}</span>}
              </div>
            </div>
          </div>
        </motion.div>

        {/* Stat tiles */}
        <motion.div className="gfix-profile__stats" variants={staggerVariants} initial="hidden" animate="visible">
          <StatTile label="POINTS THIS WEEK" value={stats?.weeklyPoints} meta="Current week" icon={Trophy} color="#3b82f6" />
          <StatTile label="TASKS DONE THIS WEEK" value={stats?.tasksCompleted} meta={stats && stats.tasksCompleted > 0 ? 'Well done' : 'Keep it up!'} icon={CheckCircle2} color="#22c55e" />
          <StatTile label="OPEN TASKS" value={openTasks} meta="In your queue" icon={ListTodo} color="#eab308" />
          <StatTile label="OVERDUE" value={counts?.overdue} meta={counts && counts.overdue > 0 ? 'Needs attention' : 'All caught up'} icon={AlertTriangle} color="#ef4444" />
        </motion.div>

        {/* Two-column body */}
        <div className="gfix-profile__grid">
          <div className="gfix-profile__col">
            <SectionCard
              icon={<User size={14} />}
              title="Account Information"
              action={
                !editingAccount ? (
                  <button className="gfix-profile-card__edit-btn" onClick={() => setEditingAccount(true)}>
                    <Pencil size={13} /> Edit
                  </button>
                ) : (
                  <div className="gfix-profile-card__action-btns">
                    <button className="gfix-profile-card__action-btn gfix-profile-card__action-btn--cancel" onClick={() => { setEditingAccount(false); setName(savedName); setEmail(savedEmail); }}>
                      <X size={14} />
                    </button>
                    <button
                      className="gfix-profile-card__action-btn gfix-profile-card__action-btn--save"
                      onClick={() => {
                        if (name.trim() && name !== savedName) nameMutation.mutate(name.trim());
                        if (email.trim() && email !== savedEmail && user?.role === 'CEO') emailMutation.mutate(email.trim());
                        setEditingAccount(false);
                      }}
                      disabled={nameMutation.isPending || emailMutation.isPending}
                    >
                      <Check size={14} />
                    </button>
                  </div>
                )
              }
            >
              <div className="gfix-profile-field">
                <div className="gfix-profile-field__icon-row">
                  <User size={16} className="gfix-profile-field__icon" />
                  <div className="gfix-profile-field__content">
                    <div className="gfix-profile-field__label">Full Name</div>
                    {editingAccount ? (
                      <div className="fw fw--sm"><input className="gfix-profile-field__input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" /></div>
                    ) : (
                      <div className="gfix-profile-field__value">{name}</div>
                    )}
                  </div>
                </div>
              </div>

              <div className="gfix-profile-field">
                <div className="gfix-profile-field__icon-row">
                  <Mail size={16} className="gfix-profile-field__icon" />
                  <div className="gfix-profile-field__content">
                    <div className="gfix-profile-field__label">Email Address</div>
                    {editingAccount && user?.role === 'CEO' ? (
                      <div className="fw fw--sm" style={{ '--dl': '-2s' } as React.CSSProperties}><input className="gfix-profile-field__input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" /></div>
                    ) : (
                      <div className="gfix-profile-field__value">{email}</div>
                    )}
                  </div>
                </div>
                {user?.role !== 'CEO' && !editingAccount && (
                  <div className="gfix-profile-hint" style={{ paddingLeft: 45 }}>
                    Contact your admin to update your email.
                  </div>
                )}
              </div>

              <div className="gfix-profile-field">
                <div className="gfix-profile-field__icon-row">
                  <Building2 size={16} className="gfix-profile-field__icon" />
                  <div className="gfix-profile-field__content">
                    <div className="gfix-profile-field__label">Role / Department</div>
                    <div className="gfix-profile-field__value">{dept?.departmentName || roleLabel(user)}</div>
                  </div>
                </div>
              </div>

              <div className="gfix-profile-field">
                <div className="gfix-profile-field__icon-row">
                  <Users size={16} className="gfix-profile-field__icon" />
                  <div className="gfix-profile-field__content">
                    <div className="gfix-profile-field__label">Team</div>
                    <div className="gfix-profile-field__value">{dept?.departmentName || '\u2014'}</div>
                  </div>
                </div>
              </div>
            </SectionCard>

            <SectionCard icon={<Bell size={14} />} title="Notifications">
              <div className="gfix-profile-switch-row">
                <div className="gfix-profile-switch__label">
                  <Bell size={18} className={notificationsOn ? 'gfix-profile-switch__icon' : 'gfix-profile-switch__icon gfix-profile-switch__icon--off'} />
                  <div className="gfix-profile-switch__text">
                    <strong>Notifications</strong>
                    <span>{notificationsOn ? 'You will receive email notifications.' : 'Push notifications are paused'}</span>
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

            <SectionCard icon={<Clock size={14} />} title="Time Format">
              <div className="gfix-profile-field">
                <div className="gfix-profile-field__icon-row">
                  <Clock size={16} className="gfix-profile-field__icon" />
                  <div className="gfix-profile-field__content">
                    <div className="gfix-profile-field__label">Clock display</div>
                    <div className="gfix-profile-hint" style={{ paddingLeft: 0 }}>
                      Choose how times appear across the portal on every device.
                    </div>
                  </div>
                </div>
              </div>
              <div className="gfix-profile-timeformat" role="radiogroup" aria-label="Time format">
                {([
                  { value: 'auto', label: 'Auto', preview: 'Device default' },
                  { value: '12', label: '12-hour', preview: '2:30 PM' },
                  { value: '24', label: '24-hour', preview: '14:30' },
                ] as const).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={timeFormat === option.value}
                    className={`gfix-profile-timeformat__option${timeFormat === option.value ? ' is-active' : ''}`}
                    disabled={timeFormatMutation.isPending}
                    onClick={() => timeFormat !== option.value && timeFormatMutation.mutate(option.value)}
                  >
                    <span className="gfix-profile-timeformat__label">{option.label}</span>
                    <span className="gfix-profile-timeformat__preview">{option.preview}</span>
                  </button>
                ))}
              </div>
            </SectionCard>

            <SectionCard icon={<Sparkles size={14} />} title="App">
              <div className="gfix-profile-app-card">
                <div className="gfix-profile-app-card__icon">
                  <Sparkles size={24} />
                </div>
                <div className="gfix-profile-app-card__content">
                  <div className="gfix-profile-app-card__title">
                    Install GFX Portal <span className="gfix-profile-app-card__badge">Recommended</span>
                  </div>
                  <p className="gfix-profile-app-card__desc">
                    Install GFX Portal for a full-screen app and push notifications that arrive even when it's closed. Get things done faster with a native app experience.
                  </p>
                  <div className="gfix-profile-app-actions">
                    <InstallAppButton />
                    <EnableNotificationsButton />
                  </div>
                </div>
              </div>
            </SectionCard>
          </div>

          <div className="gfix-profile__col">
            <SectionCard icon={<Shield size={14} />} title="Security">
              <div className="gfix-security-row">
                <Lock size={16} className="gfix-profile-field__icon" />
                <div className="gfix-security-row__content">
                  <div className="gfix-profile-field__label">Current Password</div>
                  <div className="fw fw--sm">
                    <input
                      type="password"
                      className="gfix-security-row__input"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Enter current password"
                      autoComplete="current-password"
                    />
                  </div>
                </div>
              </div>

              <div className="gfix-security-row">
                <Lock size={16} className="gfix-profile-field__icon" />
                <div className="gfix-security-row__content">
                  <div className="gfix-profile-field__label">New Password</div>
                  <div className="fw fw--sm" style={{ '--dl': '-2s' } as React.CSSProperties}>
                    <input
                      type="password"
                      className="gfix-security-row__input"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Enter new password"
                      autoComplete="new-password"
                    />
                  </div>
                </div>
              </div>

              <div className="gfix-security-row gfix-security-row--last">
                <Lock size={16} className="gfix-profile-field__icon" />
                <div className="gfix-security-row__content">
                  <div className="gfix-profile-field__label">Confirm New Password</div>
                  <div className="fw fw--sm" style={{ '--dl': '-4s' } as React.CSSProperties}>
                    <input
                      type="password"
                      className="gfix-security-row__input"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirm new password"
                      autoComplete="new-password"
                    />
                  </div>
                </div>
              </div>

              <div className="gfix-security-actions">
                {currentPassword && newPassword && confirmPassword && (
                  <button
                    className="gbtn ml-8 p-8 gbtn--md gbtn--primary"
                    onClick={() => {
                      if (newPassword !== confirmPassword) {
                        alert('New passwords do not match');
                        return;
                      }
                      passwordMutation.mutate();
                    }}
                    disabled={passwordMutation.isPending}
                  >
                    {passwordMutation.isPending ? 'Updating...' : 'Update Password'}
                  </button>
                )}
              </div>

              <div className="gfix-profile-hint-box">
                <Info size={16} className="gfix-profile-hint-box__icon" />
                <p className="gfix-profile-hint-box__text ">
                  Password must be at least 8 characters and contain an uppercase letter, a lowercase letter, a number, and a special character.
                </p>
              </div>
            </SectionCard>
          </div>
        </div>
      </div>
    </PageShell>
  );
}