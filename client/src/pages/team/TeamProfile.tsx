import { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { Camera, Loader2, Bell, BellOff } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { useAppMutation } from '../../hooks/useAppMutation';
import { profileApi } from '../../api/profile';
import { apiClient } from '../../api/client';
import { GAvatar } from '../../components/ui/GAvatar';
import { InstallAppButton, EnableNotificationsButton } from '../../components/pwa/InstallApp';
import '../tasks.css';
import '../phase6.css';

export default function TeamProfile() {
  const { user, login } = useAuth();
  const [name, setName]         = useState('');
  const [savedName, setSavedName] = useState('');
  const [email, setEmail]       = useState('');
  const [savedEmail, setSavedEmail] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [notificationsOn, setNotificationsOn] = useState(true);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    if (user) { setName(user.name); setSavedName(user.name); setEmail(user.email); setSavedEmail(user.email); setAvatarUrl(user.avatarUrl ?? ''); setNotificationsOn(user.notificationsEnabled !== false); }
  }, [user]);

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

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="My Profile" />
        <main className="page-area">
          <div className="p6-page" style={{ alignItems: 'center' }}>
            <div className="p6-header" style={{ maxWidth: 640, width: '100%' }}>
              <div className="p6-header__left"><h1>My Profile</h1><p>View and update your profile</p></div>
            </div>

            <div className="profile-card">
              {/* Hero */}
              <div className="profile-card__hero">
                <div className="profile-card__avatar-wrap">
                  <GAvatar src={avatarUrl} name={name} size="xxl" />
                  <label className="profile-card__avatar-edit">
                    {uploading ? <Loader2 size={20} style={{ color: 'var(--text-primary)' }} className="animate-spin" /> : <Camera size={20} style={{ color: 'var(--text-primary)' }} />}
                    <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleAvatarUpload} />
                  </label>
                </div>
                <h2 className="profile-card__name">{name}</h2>
                <div className="profile-card__email">{email}</div>
                <div className="profile-card__badges">
                  <span className="people-card__badge people-card__badge--role">{user?.role}</span>
                </div>
              </div>

              <div className="profile-card__divider" />

              {/* Info section */}
              <div className="profile-card__section">
                <div className="profile-card__section-title">Account Info</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Full Name
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <input value={name} onChange={(e) => setName(e.target.value)} style={{ flex: 1, height: 36, padding: '0 12px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', outline: 'none' }} />
                      {nameDirty && (
                        <button className="tasks-btn tasks-btn--primary" style={{ whiteSpace: 'nowrap', height: 36 }} onClick={() => nameMutation.mutate(name.trim())} disabled={nameMutation.isPending}>
                          {nameMutation.isPending ? 'Saving…' : 'Save'}
                        </button>
                      )}
                    </div>
                  </label>
                  {user?.role === 'CEO' ? (
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                      Email Address
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <input value={email} onChange={(e) => setEmail(e.target.value)} style={{ flex: 1, height: 36, padding: '0 12px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', outline: 'none' }} />
                        {email.trim() !== savedEmail && email.trim().length > 0 && (
                          <button className="tasks-btn tasks-btn--primary" style={{ whiteSpace: 'nowrap', height: 36 }} onClick={() => emailMutation.mutate(email.trim())} disabled={emailMutation.isPending}>
                            {emailMutation.isPending ? 'Saving…' : 'Save'}
                          </button>
                        )}
                      </div>
                    </label>
                  ) : (
                    <>
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                        Email Address
                        <input readOnly disabled value={email} style={{ height: 36, padding: '0 12px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)', opacity: 0.7, cursor: 'not-allowed' }} />
                      </label>
                      <p style={{ fontSize: 12, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', margin: 0 }}>
                        Contact your admin to update your email.
                      </p>
                    </>
                  )}
                </div>
              </div>

              {/* Security section (Password) */}
              <div className="profile-card__section">
                <div className="profile-card__section-title">Security</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Current Password
                    <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} style={{ height: 36, padding: '0 12px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', outline: 'none' }} />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    New Password
                    <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} style={{ height: 36, padding: '0 12px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', outline: 'none' }} />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', fontFamily: 'var(--font-sans)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Confirm New Password
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} style={{ flex: 1, height: 36, padding: '0 12px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', fontFamily: 'var(--font-sans)', outline: 'none' }} />
                      {currentPassword && newPassword && confirmPassword && (
                        <button 
                          className="tasks-btn tasks-btn--primary" 
                          style={{ whiteSpace: 'nowrap', height: 36 }} 
                          onClick={() => {
                            if (newPassword !== confirmPassword) {
                              alert('New passwords do not match');
                              return;
                            }
                            passwordMutation.mutate();
                          }} 
                          disabled={passwordMutation.isPending}
                        >
                          {passwordMutation.isPending ? 'Updating…' : 'Update Password'}
                        </button>
                      )}
                    </div>
                  </label>
                </div>
              </div>

              {/* App / install */}
              <div className="profile-card__section">
                <div className="profile-card__section-title">App</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: 0, lineHeight: 1.6 }}>
                    Install GFix Portal for a full-screen app and push notifications that arrive even when it's closed.
                    On iPhone you must install to the Home Screen first, then open it from the icon to enable notifications.
                  </p>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <InstallAppButton />
                    <EnableNotificationsButton />
                  </div>
                </div>
              </div>

              {/* Notifications toggle */}
              <div className="profile-card__section">
                <div className="profile-card__section-title">Notifications</div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {notificationsOn
                      ? <Bell size={18} style={{ color: 'var(--accent)' }} />
                      : <BellOff size={18} style={{ color: 'var(--text-tertiary)' }} />
                    }
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>
                        {notificationsOn ? 'Notifications on' : 'Notifications off'}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 1 }}>
                        {notificationsOn ? 'You will receive push notifications' : 'Push notifications are paused'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={notificationsOn}
                    disabled={notificationsMutation.isPending}
                    onClick={() => notificationsMutation.mutate(!notificationsOn)}
                    style={{
                      position: 'relative',
                      width: 44,
                      height: 24,
                      borderRadius: 12,
                      border: 'none',
                      cursor: 'pointer',
                      flexShrink: 0,
                      background: notificationsOn ? 'var(--accent)' : 'var(--border-bright)',
                      transition: 'background 200ms',
                    }}
                  >
                    <span
                      style={{
                        position: 'absolute',
                        top: 2,
                        left: notificationsOn ? 22 : 2,
                        width: 20,
                        height: 20,
                        borderRadius: '50%',
                        background: '#fff',
                        transition: 'left 200ms',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                      }}
                    />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
