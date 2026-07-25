import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Lock, Eye, EyeOff, AlertTriangle, CheckCircle2, ArrowLeft } from 'lucide-react';
import { authApi } from '../../api/auth';
import './auth.css';

export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const [tokenStatus, setTokenStatus] = useState<'checking' | 'valid' | 'invalid'>('checking');

  const [shaking, setShaking] = useState(false);
  const triggerShake = () => { setShaking(true); setTimeout(() => setShaking(false), 450); };

  useEffect(() => {
    if (!token) return;
    authApi.verifyResetToken(token)
      .then(() => setTokenStatus('valid'))
      .catch(() => setTokenStatus('invalid'));
  }, [token]);

  if (!token) {
    return (
      <div className="auth-shell">
        <div className="auth-left">
          <div className="auth-left-inner">
            <div className="auth-wordmark">
              <div className="auth-wordmark-row">
                <img src="https://ik.imagekit.io/vveiuli91/Pictures/Logo%202%20Black%20Theme.png" alt="GFix Digital" className="auth-logo-img auth-logo-img--dark" style={{ height: 100 }} />
                <img src="https://ik.imagekit.io/vveiuli91/Pictures/Logo%202.png?updatedAt=1778654364670" alt="GFix Digital" className="auth-logo-img auth-logo-img--light" style={{ height: 100 }} />
              </div>
              <span className="auth-logo-sub">Internal Portal</span>
            </div>
            <div className="auth-form-card" style={{ textAlign: 'center' }}>
              <AlertTriangle size={40} color="var(--danger)" style={{ margin: '0 auto 12px' }} />
              <h2 className="auth-heading" style={{ textAlign: 'center' }}>Invalid link</h2>
              <p className="auth-sub" style={{ textAlign: 'center' }}>This password reset link is missing or invalid. Please request a new one.</p>
              <button
                type="button"
                onClick={() => navigate('/forgot-password')}
                style={{
                  width: '100%', padding: '11px', background: 'var(--accent)', color: 'var(--bg-base)',
                  border: 'none', borderRadius: 'var(--radius-sm)', fontSize: 14, fontWeight: 600,
                  fontFamily: 'var(--font-sans)', cursor: 'pointer', marginTop: 8,
                }}
              >
                Request new link
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (tokenStatus === 'checking') {
    return (
      <div className="auth-shell">
        <div className="auth-left">
          <div className="auth-left-inner">
            <div className="auth-wordmark">
              <div className="auth-wordmark-row">
                <img src="https://ik.imagekit.io/vveiuli91/Pictures/Logo%202%20Black%20Theme.png" alt="GFix Digital" className="auth-logo-img auth-logo-img--dark" style={{ height: 100 }} />
                <img src="https://ik.imagekit.io/vveiuli91/Pictures/Logo%202.png?updatedAt=1778654364670" alt="GFix Digital" className="auth-logo-img auth-logo-img--light" style={{ height: 100 }} />
              </div>
              <span className="auth-logo-sub">Internal Portal</span>
            </div>
            <div className="auth-form-card" style={{ textAlign: 'center' }}>
              <p className="auth-sub" style={{ textAlign: 'center' }}>Verifying link…</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (tokenStatus === 'invalid') {
    return (
      <div className="auth-shell">
        <div className="auth-left">
          <div className="auth-left-inner">
            <div className="auth-wordmark">
              <div className="auth-wordmark-row">
                <img src="https://ik.imagekit.io/vveiuli91/Pictures/Logo%202%20Black%20Theme.png" alt="GFix Digital" className="auth-logo-img auth-logo-img--dark" style={{ height: 100 }} />
                <img src="https://ik.imagekit.io/vveiuli91/Pictures/Logo%202.png?updatedAt=1778654364670" alt="GFix Digital" className="auth-logo-img auth-logo-img--light" style={{ height: 100 }} />
              </div>
              <span className="auth-logo-sub">Internal Portal</span>
            </div>
            <div className="auth-form-card" style={{ textAlign: 'center' }}>
              <AlertTriangle size={40} color="var(--danger)" style={{ margin: '0 auto 12px' }} />
              <h2 className="auth-heading" style={{ textAlign: 'center' }}>Link expired or already used</h2>
              <p className="auth-sub" style={{ textAlign: 'center' }}>This password reset link is invalid, has expired, or has already been used. Please request a new one.</p>
              <button
                type="button"
                onClick={() => navigate('/forgot-password')}
                style={{
                  width: '100%', padding: '11px', background: 'var(--accent)', color: 'var(--bg-base)',
                  border: 'none', borderRadius: 'var(--radius-sm)', fontSize: 14, fontWeight: 600,
                  fontFamily: 'var(--font-sans)', cursor: 'pointer', marginTop: 8,
                }}
              >
                Request new link
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!password.trim()) {
      setError('Password is required.');
      triggerShake();
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      triggerShake();
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      triggerShake();
      return;
    }

    setLoading(true);
    try {
      await authApi.resetPassword(token, password);
      setSuccess(true);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Failed to reset password. The link may have expired.';
      setError(msg);
      triggerShake();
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
              <img src="https://ik.imagekit.io/vveiuli91/Pictures/Logo%202%20Black%20Theme.png" alt="GFix Digital" className="auth-logo-img auth-logo-img--dark" style={{ height: 100 }} />
              <img src="https://ik.imagekit.io/vveiuli91/Pictures/Logo%202.png?updatedAt=1778654364670" alt="GFix Digital" className="auth-logo-img auth-logo-img--light" style={{ height: 100 }} />
            </div>
            <span className="auth-logo-sub">Internal Portal</span>
          </div>

          <motion.div
            className="auth-form-card"
            animate={shaking ? { x: [0, -10, 10, -10, 10, 0] } : { x: 0 }}
            transition={{ duration: 0.4 }}
          >
            <div>
              <h2 className="auth-heading">Set new password</h2>
              <p className="auth-sub">Choose a strong password for your account.</p>
            </div>

            <AnimatePresence mode="wait">
              {success ? (
                <motion.div
                  key="success"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: '24px 0', textAlign: 'center' }}
                >
                  <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'var(--success-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <CheckCircle2 size={28} color="var(--success)" />
                  </div>
                  <div>
                    <p style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6 }}>Password reset complete</p>
                    <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>Your password has been updated. You can now sign in with your new password.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    style={{ marginTop: 8, padding: '10px 24px', background: 'var(--accent)', color: 'var(--bg-base)', border: 'none', borderRadius: 'var(--radius-sm)', fontSize: 14, fontWeight: 600, fontFamily: 'var(--font-sans)', cursor: 'pointer' }}
                  >
                    Sign in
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
                      <motion.div className="auth-error-row" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}>
                        <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                        <span>{error}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                    <div className="ginput-wrap">
                      <div className={`ginput-field${error && !password.trim() ? ' ginput-field--error' : ''}`}>
                        <span className="ginput-icon"><Lock size={14} /></span>
                        <input
                          id="reset-password"
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="ginput-input"
                          placeholder=" "
                          autoComplete="new-password"
                        />
                        <label htmlFor="reset-password" className="ginput-label">New password</label>
                        <button type="button" className="ginput-pw-toggle" onClick={() => setShowPassword(v => !v)} tabIndex={-1}>
                          {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>

                    <div className="ginput-wrap">
                      <div className={`ginput-field${error && password !== confirmPassword ? ' ginput-field--error' : ''}`}>
                        <span className="ginput-icon"><Lock size={14} /></span>
                        <input
                          id="reset-confirm-password"
                          type={showPassword ? 'text' : 'password'}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="ginput-input"
                          placeholder=" "
                          autoComplete="new-password"
                        />
                        <label htmlFor="reset-confirm-password" className="ginput-label">Confirm password</label>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading}
                      style={{
                        width: '100%', padding: '11px',
                        background: loading ? 'var(--accent-muted)' : 'var(--accent)',
                        color: loading ? 'var(--accent)' : 'var(--bg-base)',
                        border: loading ? '1px solid rgba(255,138,61,0.3)' : 'none',
                        borderRadius: 'var(--radius-sm)', fontSize: 14, fontWeight: 600,
                        fontFamily: 'var(--font-sans)', cursor: loading ? 'not-allowed' : 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                        transition: 'background 150ms, color 150ms', marginTop: 4,
                      }}
                    >
                      {loading ? 'Resetting…' : 'Reset password'}
                    </button>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="button"
              onClick={() => navigate('/login')}
              style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text-secondary)', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'var(--font-sans)', padding: '4px 0', marginTop: 4 }}
            >
              <ArrowLeft size={14} /> Back to sign in
            </button>
          </motion.div>
        </div>

        <p className="auth-bottom">GFix Digital internal portal invite-only access.</p>
      </div>
    </div>
  );
}
