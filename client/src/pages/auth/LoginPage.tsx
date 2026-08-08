import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import { Mail, Lock, AlertTriangle, Eye, EyeOff, ArrowRight, Shield } from 'lucide-react';
import { authApi } from '../../api/auth';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../components/ui/Toast';
import type { Role } from '../../types';

import './auth.css';

export function AuthRightPanel() {
  return null;
}

// ── Stagger container variants ─────────────────────────────────
const containerVariants: Variants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.07, delayChildren: 0.15 },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] } },
};

// ── Login Page ────────────────────────────────────────────────
export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const toast = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
      toast.success(`Welcome back, ${user.name}.`);
      const home: Record<Role, string> = {
        CEO: '/ceo/dashboard',
        MD: '/ceo/dashboard',
        LEADER: '/leader/dashboard',
        TEAM: '/team/dashboard',
      };
      navigate(home[user.role]);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Invalid credentials. Please try again.';
      setError(msg);
      toast.error(msg);
      triggerShake();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell-v2">
      {/* Left branding panel */}
      <div className="auth-brand-panel" aria-hidden="true">
        <div className="auth-grid-overlay" />
        <div className="auth-orb auth-orb--1" />
        <div className="auth-orb auth-orb--2" />
        <div className="auth-orb auth-orb--3" />
        <div className="auth-grain" />

        <div className="auth-brand-content">
          <motion.div
            className="auth-brand-logo"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
          >
            <img
              src="https://ik.imagekit.io/vveiuli91/Pictures/Logo%202%20Black%20Theme.png"
              alt="GFix Digital"
              className="auth-brand-img"
            />
          </motion.div>

          <motion.div
            className="auth-brand-text"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.25 }}
          >
            <h1 className="auth-brand-headline">Internal<br />Portal</h1>
            <p className="auth-brand-tagline">Secure access for GFix Digital team members.</p>
          </motion.div>

          <motion.div
            className="auth-brand-pills"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.5 }}
          >
            <span className="auth-brand-pill"><Shield size={11} />Invite only</span>
            <span className="auth-brand-pill">Role-based access</span>
            <span className="auth-brand-pill">End-to-end encrypted</span>
          </motion.div>
        </div>

        <motion.p
          className="auth-brand-stamp"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.7, duration: 0.5 }}
        >
          {new Date().getFullYear()} GFix Digital. All rights reserved.
        </motion.p>
      </div>

      {/* Right form panel */}
      <div className="auth-form-panel">
        <div className="auth-form-grain" />

        <motion.div
          ref={formRef}
          className="auth-form-inner"
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
          {/* Mobile logo */}
          <motion.div className="auth-mobile-logo" variants={itemVariants}>
            <img
              src="https://ik.imagekit.io/vveiuli91/Pictures/Logo%202%20Black%20Theme.png"
              alt="GFix Digital"
              className="auth-logo-img auth-logo-img--dark"
              style={{ height: 52 }}
            />
            <img
              src="https://ik.imagekit.io/vveiuli91/Pictures/Logo%202.png?updatedAt=1778654364670"
              alt="GFix Digital"
              className="auth-logo-img auth-logo-img--light"
              style={{ height: 52 }}
            />
          </motion.div>

          {/* Heading */}
          <motion.div className="auth-form-header" variants={itemVariants}>
            <h2 className="auth-form-title">Sign in</h2>
            <p className="auth-form-subtitle">Internal access — authorised personnel only.</p>
          </motion.div>

          {/* Error banner */}
          <AnimatePresence>
            {error && (
              <motion.div
                className="auth-error-row"
                initial={{ opacity: 0, y: -8, height: 0, marginBottom: 0 }}
                animate={{ opacity: 1, y: 0, height: 'auto', marginBottom: 4 }}
                exit={{ opacity: 0, y: -8, height: 0, marginBottom: 0 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
              >
                <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Form */}
          <motion.form
            onSubmit={handleSubmit}
            style={{ display: 'flex', flexDirection: 'column', gap: 14, width: '100%' }}
            variants={itemVariants}
          >
            {/* Email */}
            <motion.div
              className="ginput-wrap"
              animate={shaking && !email.trim() ? { x: [0, -10, 10, -8, 8, -4, 4, 0] } : { x: 0 }}
              transition={{ duration: 0.45 }}
            >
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
                <label htmlFor="login-email" className="ginput-label">Email address</label>
              </div>
            </motion.div>

            {/* Password */}
            <motion.div
              className="ginput-wrap"
              animate={shaking && !password.trim() ? { x: [0, -10, 10, -8, 8, -4, 4, 0] } : { x: 0 }}
              transition={{ duration: 0.45 }}
            >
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
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </motion.div>

            {/* Remember + Forgot */}
            <div className="auth-options-row">
              <label className="auth-toggle-wrap">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                <span className="auth-toggle-track" />
                <span className="auth-remember-label">Keep me signed in</span>
              </label>
              <button
                type="button"
                className="auth-forgot-btn"
                onClick={() => navigate('/forgot-password')}
              >
                Forgot password?
              </button>
            </div>

            {/* Submit */}
            <button
              id="btn-login"
              type="submit"
              disabled={loading}
              className={`auth-submit-btn${loading ? ' auth-submit-btn--loading' : ''}`}
            >
              <span className="auth-submit-label">
                {loading ? 'Signing in…' : 'Sign in'}
              </span>
              {!loading && <ArrowRight size={16} className="auth-submit-arrow" />}
              {loading && <span className="auth-submit-spinner" />}
            </button>
          </motion.form>

          <motion.p className="auth-form-note" variants={itemVariants}>
            Access is restricted to invited team members only.
          </motion.p>
        </motion.div>
      </div>
    </div>
  );
}
