import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Mail, AlertTriangle, CheckCircle2, ArrowLeft } from 'lucide-react';
import { authApi } from '../../api/auth';
import './auth.css';

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  const isValidEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email.trim()) {
      setError('Email is required.');
      return;
    }
    if (!isValidEmail(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      await authApi.forgotPassword(email.trim());
      setSuccess(true);
    } catch {
      // Even on error, show success to prevent email enumeration
      setSuccess(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-left">
        <div className="auth-left-inner">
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

          <div className="auth-form-card">
            <div>
              <h2 className="auth-heading">Forgot password?</h2>
              <p className="auth-sub">
                Enter your email address and we'll send you a link to reset your password.
              </p>
            </div>

            <AnimatePresence mode="wait">
              {success ? (
                <motion.div
                  key="success"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 16,
                    padding: '24px 0',
                    textAlign: 'center',
                  }}
                >
                  <div
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: '50%',
                      background: 'var(--success-muted)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <CheckCircle2 size={28} color="var(--success)" />
                  </div>
                  <div>
                    <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6 }}>
                      Check your email
                    </p>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      If an account with <strong>{email}</strong> exists, we've sent a password reset link.
                      The link expires in 1 hour.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    style={{
                      marginTop: 8,
                      padding: '10px 24px',
                      background: 'var(--accent)',
                      color: 'var(--bg-base)',
                      border: 'none',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: 14,
                      fontWeight: 600,
                      fontFamily: 'var(--font-sans)',
                      cursor: 'pointer',
                    }}
                  >
                    Back to Sign in
                  </button>
                </motion.div>
              ) : (
                <motion.div
                  key="form"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                >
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
                    <div className="ginput-wrap">
                      <div className="fw">
                        <div className={`ginput-field${error && !email.trim() ? ' ginput-field--error' : ''}`}>
                          <span className="ginput-icon"><Mail size={14} /></span>
                          <input
                            id="forgot-email"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="ginput-input"
                            placeholder=" "
                            autoComplete="email"
                            autoFocus
                          />
                          <label htmlFor="forgot-email" className="ginput-label">Email address</label>
                        </div>
                      </div>
                    </div>

                    <button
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
                      {loading ? 'Sending…' : 'Send reset link'}
                    </button>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="button"
              onClick={() => navigate('/login')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 13,
                color: 'var(--text-secondary)',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                fontFamily: 'var(--font-sans)',
                padding: '4px 0',
                marginTop: 4,
              }}
            >
              <ArrowLeft size={14} /> Back to sign in
            </button>
          </div>
        </div>

        <p className="auth-bottom">GFix Digital internal portal invite-only access.</p>
      </div>
    </div>
  );
}
