import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { User, Lock, AlertTriangle, ShieldCheck } from 'lucide-react';
import { authApi } from '../../api/auth';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../components/ui/Toast';
import type { Role } from '../../types';
import { GInput } from '../../components/ui/GInput';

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
  
  const [rules, setRules] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);

  useEffect(() => {
    fetch('/rules.txt')
      .then((res) => res.text())
      .then((text) => setRules(text))
      .catch((err) => console.error('Failed to load rules:', err));
  }, []);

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
    if (!agreed) {
      setError('You must read and agree to all terms, rules & policies.');
      toast.error('You must read and agree to all terms, rules & policies.');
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
                src="/Logo%202%20Black%20Theme.png"
                alt="GFix Digital"
                className="auth-logo-img auth-logo-img--dark"
                style={{ height: 100 }}
              />
              <img
                src="/Logo%202%20White%20Theme.png"
                alt="GFix Digital"
                className="auth-logo-img auth-logo-img--light"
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

              {/* Terms, Rules & Policies */}
              <div className="flex flex-col gap-1.5 mt-2">
                <span className="text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-wider flex items-center gap-1">
                  <ShieldCheck size={12} className="text-[var(--accent)]" />
                  Terms, Rules & Policies
                </span>
                
                <div
                  onScroll={(e) => {
                    const target = e.currentTarget;
                    if (target.scrollHeight - target.scrollTop <= target.clientHeight + 25) {
                      setHasScrolledToBottom(true);
                    }
                  }}
                  className="p-3 rounded-lg border border-[var(--border)] bg-[var(--bg-surface-2)]/40 overflow-y-auto max-h-36 text-[11px] text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap select-none"
                  style={{
                    fontFamily: 'var(--font-sans)',
                    scrollbarWidth: 'thin',
                    scrollbarColor: 'var(--border) transparent',
                  }}
                >
                  {rules || 'Loading terms and policies...'}
                </div>

                <label className="flex items-start gap-2 mt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={agreed}
                    disabled={!hasScrolledToBottom}
                    onChange={(e) => setAgreed(e.target.checked)}
                    className="mt-0.5 rounded border-[var(--border)] text-[var(--accent)] focus:ring-[var(--accent)] focus:ring-offset-0 disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{
                      accentColor: 'var(--accent)',
                      width: 14,
                      height: 14,
                      cursor: hasScrolledToBottom ? 'pointer' : 'not-allowed',
                    }}
                  />
                  <span className="text-xs text-[var(--text-secondary)] leading-tight">
                    I read and agree to follow all GFix Digital Terms, Rules & Policies
                    {!hasScrolledToBottom && (
                      <span className="block text-[10px] text-amber-500/80 font-medium mt-0.5 animate-pulse">
                        (Please scroll all rules to the bottom to unlock this checkbox)
                      </span>
                    )}
                  </span>
                </label>
              </div>

              <button
                id="btn-accept-invite"
                type="submit"
                disabled={loading || !agreed}
                style={{
                  width: '100%',
                  padding: '11px',
                  background: (loading || !agreed) ? 'var(--accent-muted)' : 'var(--accent)',
                  color: (loading || !agreed) ? 'var(--accent)' : 'var(--bg-base)',
                  border: (loading || !agreed) ? '1px solid rgba(255,138,61,0.3)' : 'none',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: 14,
                  fontWeight: 600,
                  fontFamily: 'var(--font-sans)',
                  cursor: (loading || !agreed) ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  transition: 'background 150ms, color 150ms',
                  marginTop: 4,
                }}
              >
                {loading ? 'Creating account…' : 'Create account & sign in'}
              </button>
            </form>
          </motion.div>
        </div>

        <p className="auth-bottom">GFix Digital internal portal — invite-only access.</p>
      </div>

    </div>
  );
}
