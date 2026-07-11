import { useState, useEffect } from 'react';
import { Building2, CreditCard, Puzzle, Sun, Moon, Monitor } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { useToast } from '../../components/ui/Toast';
import '../phase6.css';
import '../tasks.css';

export default function CeoSettings() {
  const toast = useToast();
  const [orgName, setOrgName] = useState('GFix Digital');
  const [domain, setDomain] = useState('gfixdigital.com');
  const [timezone, setTimezone] = useState('UTC+5 (Pakistan Standard Time)');
  const [activeTab, setActiveTab] = useState<'org' | 'billing' | 'integrations'>('org');
  const [isSaving, setIsSaving] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>('system');

  useEffect(() => {
    const saved = localStorage.getItem('gfix-theme') as 'light' | 'dark' | 'system' | null;
    const t = saved ?? 'system';
    setTheme(t);
    applyTheme(t);
  }, []);

  useEffect(() => {
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => document.documentElement.classList.toggle('dark', e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [theme]);

  const applyTheme = (t: 'light' | 'dark' | 'system') => {
    localStorage.setItem('gfix-theme', t);
    setTheme(t);
    if (t === 'dark') {
      document.documentElement.classList.add('dark');
    } else if (t === 'light') {
      document.documentElement.classList.remove('dark');
    } else {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.classList.toggle('dark', prefersDark);
    }
  };

  const themeOptions = [
    { value: 'light' as const,  label: 'White Theme',    icon: Sun },
    { value: 'dark' as const,   label: 'Black Theme',    icon: Moon },
    { value: 'system' as const, label: 'System Default', icon: Monitor },
  ];

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setTimeout(() => {
      setIsSaving(false);
      toast.success('Organization settings updated successfully.');
    }, 800);
  };

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Settings" />
        <main className="page-area">
          <div className="p6-page p6-page--wide">
            {/* Header */}
            <div className="p6-header">
              <div className="p6-header__left">
                <h1>Settings</h1>
                <p>Organisation-wide management and preferences</p>
              </div>
            </div>

            <div className="settings-layout">
              {/* Left nav */}
              <nav className="settings-nav">
                <button
                  type="button"
                  className={`settings-nav__item ${activeTab === 'org' ? 'settings-nav__item--active' : 'settings-nav__item--dim'}`}
                  style={{ border: 'none', background: 'none', textAlign: 'left', width: '100%' }}
                  onClick={() => setActiveTab('org')}
                >
                  <Building2 size={13} /> Organization
                </button>
                <button
                  type="button"
                  className={`settings-nav__item ${activeTab === 'billing' ? 'settings-nav__item--active' : 'settings-nav__item--dim'}`}
                  style={{ border: 'none', background: 'none', textAlign: 'left', width: '100%' }}
                  onClick={() => setActiveTab('billing')}
                >
                  <CreditCard size={13} /> Billing
                </button>
                <button
                  type="button"
                  className={`settings-nav__item ${activeTab === 'integrations' ? 'settings-nav__item--active' : 'settings-nav__item--dim'}`}
                  style={{ border: 'none', background: 'none', textAlign: 'left', width: '100%' }}
                  onClick={() => setActiveTab('integrations')}
                >
                  <Puzzle size={13} /> Integrations
                </button>
              </nav>

              {/* Right content */}
              <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', overflow: 'hidden', padding: 24, flex: 1 }}>
                {activeTab === 'org' && (
                  <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 480 }}>
                    <h3 style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Organization Details</h3>
                    
                    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                      Organization Name
                      <input
                        type="text"
                        value={orgName}
                        onChange={(e) => setOrgName(e.target.value)}
                        required
                        style={{ height: 36, padding: '0 12px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', outline: 'none' }}
                      />
                    </label>

                    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                      Primary Domain
                      <input
                        type="text"
                        value={domain}
                        onChange={(e) => setDomain(e.target.value)}
                        required
                        style={{ height: 36, padding: '0 12px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', outline: 'none' }}
                      />
                    </label>

                    <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                      System Timezone
                      <select
                        value={timezone}
                        onChange={(e) => setTimezone(e.target.value)}
                        style={{ height: 36, padding: '0 12px', background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--text-primary)', outline: 'none', cursor: 'pointer' }}
                      >
                        <option value="UTC+5 (Pakistan Standard Time)">UTC+5 (Pakistan Standard Time)</option>
                        <option value="UTC+0 (GMT)">UTC+0 (GMT)</option>
                        <option value="UTC-5 (EST)">UTC-5 (EST)</option>
                      </select>
                    </label>

                    <label style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                      Theme
                      <div style={{ display: 'flex', gap: 8 }}>
                        {themeOptions.map(opt => {
                          const Icon = opt.icon;
                          const active = theme === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => applyTheme(opt.value)}
                              style={{
                                flex: 1,
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                padding: '10px 14px',
                                background: active ? 'var(--accent)' : 'var(--bg-surface-2)',
                                color: active ? '#fff' : 'var(--text-primary)',
                                border: active ? '1px solid var(--accent)' : '1px solid var(--border)',
                                borderRadius: 'var(--radius-sm)',
                                fontSize: 12,
                                fontWeight: active ? 600 : 500,
                                cursor: 'pointer',
                                transition: 'all 120ms',
                                fontFamily: 'var(--font-sans)',
                              }}
                            >
                              <Icon size={16} />
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </label>

                    <button
                      type="submit"
                      disabled={isSaving}
                      className="tasks-btn tasks-btn--primary"
                      style={{ width: 'fit-content', padding: '0 20px', height: 36, marginTop: 10 }}
                    >
                      {isSaving ? 'Saving Changes…' : 'Save Changes'}
                    </button>
                  </form>
                )}

                {activeTab === 'billing' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <h3 style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Billing Overview</h3>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>Your account is currently on the <strong>GFix Enterprise Plan</strong>.</p>
                    <div style={{ padding: 16, background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>Next invoice: July 15, 2026</div>
                        <div style={{ fontSize: 11, color: 'var(--text-tertiary)' }}>Auto-renew is active via Visa ending in 4242</div>
                      </div>
                      <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto', height: 32 }}>Manage Billing</button>
                    </div>
                  </div>
                )}

                {activeTab === 'integrations' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <h3 style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>Third-Party Integrations</h3>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginTop: 10 }}>
                      <div style={{ padding: 16, background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--success)' }} />
                          Slack Connection
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Synced to channel #gfix-portal-activity.</div>
                        <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto', height: 28, fontSize: 11, marginTop: 6 }}>Configure</button>
                      </div>
                      <div style={{ padding: 16, background: 'var(--bg-surface-2)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--success)' }} />
                          Google Workspace
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Single Sign-On (SSO) active for all organization domains.</div>
                        <button type="button" className="tasks-btn tasks-btn--ghost" style={{ width: 'auto', height: 28, fontSize: 11, marginTop: 6 }}>Configure</button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
