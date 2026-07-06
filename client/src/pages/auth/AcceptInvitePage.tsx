import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { User, Lock, AlertTriangle } from 'lucide-react';
import { authApi } from '../../api/auth';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../components/ui/Toast';
import type { Role } from '../../types';
import { GInput } from '../../components/ui/GInput';
import { GSpinner } from '../../components/ui/GSpinner';
import { AuthRightPanel } from './LoginPage';
import './auth.css';

export default function AcceptInvitePage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { login } = useAuth();
  const toast = useToast();

  const [name, setName]         = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm]   = useState('');
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);
  const [shaking, setShaking]   = useState(false);

  const triggerShake = () => {
    setShaking(true);
    setTimeout(() => setShaking(false), 450);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setError('Passwords do not match.');
      toast.error('Passwords do not match.');
      triggerShake();
      return;
    }
    if (!token) { setError('Invalid invite link.'); return; }
    setError('');
    setLoading(true);
    try {
      const { token: jwt, user } = await authApi.acceptInvite(token, name, password);
      login(jwt, user);
      toast.success('Account created! Welcome aboard.');
      const home: Record<Role, string> = {
        CEO:    '/ceo/dashboard',
        MD:     '/ceo/dashboard',
        LEADER: '/leader/dashboard',
        TEAM:   '/team/dashboard',
      };
      navigate(home[user.role]);
    } catch {
      setError('This invite link is invalid or has expired.');
      toast.error('This invite link is invalid or has expired.');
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
            className="auth-form-card"
            animate={shaking ? { x: [0, -10, 10, -10, 10, 0] } : { x: 0 }}
            transition={{ duration: 0.4 }}
          >
            <div>
              <h2 className="auth-heading">Set up your account</h2>
              <p className="auth-sub">
                You've been invited to join GFix Portal. Create your password below.
              </p>
            </div>

            {/* Error */}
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

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <GInput
                label="Full name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                icon={<User size={14} />}
                autoComplete="name"
              />

              <GInput
                label="Password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                icon={<Lock size={14} />}
                autoComplete="new-password"
              />

              <GInput
                label="Confirm password"
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                icon={<Lock size={14} />}
                autoComplete="new-password"
                error={confirm.length > 0 && confirm !== password ? 'Passwords do not match' : undefined}
              />

              <button
                id="btn-accept-invite"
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
                {loading ? 'Creating account…' : 'Create account & sign in'}
              </button>
            </form>
          </motion.div>
        </div>

        <p className="auth-bottom">GFix Digital internal portal — invite-only access.</p>
      </div>

      {/* ── Right column ── */}
      <AuthRightPanel />
    </div>
  );
}
