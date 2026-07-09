import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Mail, Lock, AlertTriangle, Eye, EyeOff } from 'lucide-react';
import { authApi } from '../../api/auth';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../components/ui/Toast';
import type { Role } from '../../types';
import { GAvatar } from '../../components/ui/GAvatar';
import { GSpinner } from '../../components/ui/GSpinner';
import './auth.css';

// ── Hardcoded activity feed (visual only, no API) ─────────────
const ACTIVITY = [
  { name: 'Adnan Khan',    text: 'marked Python Calculator as Done',     time: '2m ago' },
  { name: 'System',       text: 'New announcement: Weekly sync moved to Thursday', time: '1h ago' },
  { name: 'Shah Zeb Khan',text: 'joined the Technical department',       time: '3h ago' },
  { name: 'Aman Ullah',   text: 'submitted a performance review',        time: '5h ago' },
];

// ── Right-column visual panel (shared with AcceptInvite) ──────
export function AuthRightPanel() {
  return (
    <div className="auth-right">
      {/* Glassmorphism card */}
      <div className="auth-glass-card">
        <div className="auth-glass-header">
          <span className="auth-live-dot" />
          <span className="auth-glass-label">Live Activity</span>
        </div>

        {ACTIVITY.map((item, i) => (
          <div className="auth-activity-row" key={i}>
            <GAvatar name={item.name} size="sm" />
            <span className="auth-activity-text">
              <strong style={{ color: 'var(--accent)', fontWeight: 600, fontSize: 11 }}>{item.name}</strong>{' '}
              {item.text}
            </span>
            <span className="auth-activity-time">{item.time}</span>
          </div>
        ))}
      </div>

      {/* Stat pills */}
      <div className="auth-stat-pills">
        <span className="auth-stat-pill">12 tasks active</span>
        <span className="auth-stat-pill">3 reviews due</span>
        <span className="auth-stat-pill">4 members online</span>
      </div>
    </div>
  );
}

// ── Login Page ────────────────────────────────────────────────
export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const toast = useToast();

  const [email, setEmail]             = useState('');
  const [password, setPassword]       = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember]       = useState(false);
  const [error, setError]             = useState('');
  const [loading, setLoading]         = useState(false);
  const [shaking, setShaking]         = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const textPasswordRef = useRef<HTMLInputElement>(null);

  // Sync browser autofill values to React state on mount
  useEffect(() => {
    const id = setTimeout(() => {
      const emailVal = emailRef.current?.value;
      const passVal = passwordRef.current?.value;
      if (emailVal) setEmail(emailVal);
      if (passVal) setPassword(passVal);
    }, 150);
    return () => clearTimeout(id);
  }, []);

  const triggerShake = () => {
    setShaking(true);
    setTimeout(() => setShaking(false), 450);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email.trim()) {
      setError('Email is required.');
      triggerShake();
      return;
    }
    if (!password.trim()) {
      setError('Password is required.');
      triggerShake();
      return;
    }

    setLoading(true);
    try {
      const { token, user } = await authApi.login(email, password);
      login(token, user);
      toast.success(`Welcome back, ${user.name.split(' ')[0]}!`);
      const home: Record<Role, string> = {
        CEO:    '/ceo/dashboard',
        MD:     '/ceo/dashboard',
        LEADER: '/leader/dashboard',
        TEAM:   '/team/dashboard',
      };
      navigate(home[user.role]);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Invalid email or password.';
      setError(msg);
      toast.error(msg);
      triggerShake();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell">
      {/* ── Left column ── */}
      <div className="auth-left">
        <div className="auth-left-inner">
          {/* Wordmark */}
          <div className="auth-wordmark">
            <div className="auth-wordmark-row">
              <img
                src="https://ik.imagekit.io/vveiuli91/Pictures/Logo%202%20White.png?updatedAt=1778654333560"
                alt="GFix Digital"
                style={{ height: 100 }}
              />
            </div>
            <span className="auth-logo-sub">Internal Portal</span>
          </div>

          {/* Form card — shakes on error */}
          <motion.div
            ref={formRef}
            className="auth-form-card"
            animate={shaking ? { x: [0, -10, 10, -10, 10, 0] } : { x: 0 }}
            transition={{ duration: 0.4 }}
          >
            <div>
              <h2 className="auth-heading">Sign in</h2>
              <p className="auth-sub">Internal access only.</p>
            </div>

            {/* Error message */}
            <AnimatePresence>
              {error && (
                <motion.div
                  className="auth-error-row"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.15 }}
                >
                  <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{error}</span>
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Email field */}
              <div className="ginput-wrap">
                <div className={`ginput-field${error && !email.trim() ? ' ginput-field--error' : ''}`}>
                  <span className="ginput-icon"><Mail size={14} /></span>
                  <input
                    ref={emailRef}
                    id="login-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="ginput-input"
                    placeholder=" "
                    autoComplete="email"
                  />
                  <label htmlFor="login-email" className="ginput-label">Email</label>
                </div>
              </div>

              {/* Password field */}
              <div className="ginput-wrap">
                <div className={`ginput-field${error && !password.trim() ? ' ginput-field--error' : ''}`}>
                  <span className="ginput-icon"><Lock size={14} /></span>
                  <input
                    ref={passwordRef}
                    id="login-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="ginput-input"
                    placeholder=" "
                    autoComplete="current-password"
                    style={{ display: showPassword ? 'none' : '' }}
                  />
                  <input
                    ref={textPasswordRef}
                    type="text"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="ginput-input"
                    placeholder=" "
                    autoComplete="current-password"
                    style={{ display: showPassword ? '' : 'none' }}
                  />
                  <label htmlFor="login-password" className="ginput-label">Password</label>
                  <button
                    type="button"
                    className="ginput-pw-toggle"
                    onClick={() => {
                      setShowPassword((v) => {
                        const next = !v;
                        setTimeout(() => {
                          (next ? textPasswordRef : passwordRef).current?.focus();
                        }, 0);
                        return next;
                      });
                    }}
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {/* Remember me */}
              <div className="auth-remember-row">
                <label className="auth-toggle-wrap">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                  />
                  <span className="auth-toggle-track" />
                </label>
                <span className="auth-remember-label" onClick={() => setRemember(v => !v)}>
                  Remember me
                </span>
              </div>

              {/* Sign in button */}
              <button
                id="btn-login"
                type="submit"
                disabled={loading}
                style={{
                  width: '100%',
                  padding: '11px',
                  background: loading ? 'var(--accent-muted)' : 'var(--accent)',
                  color: loading ? 'var(--accent)' : 'var(--bg-base)',
                  border: loading ? '1px solid rgba(255,138,61,0.3)' : 'none',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: 14,
                  fontWeight: 600,
                  fontFamily: 'var(--font-sans)',
                  cursor: loading ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  transition: 'background 150ms, color 150ms',
                  marginTop: 4,
                }}
              >
                {loading && <GSpinner size="sm" color="var(--accent)" />}
                {loading ? 'Signing in…' : 'Sign in'}
              </button>

              <p className="auth-forgot">Forgot password?</p>
            </form>
          </motion.div>
        </div>

        <p className="auth-bottom">GFix Digital internal portal invite-only access.</p>
      </div>

      {/* ── Right column ── */}
      <AuthRightPanel />
    </div>
  );
}
