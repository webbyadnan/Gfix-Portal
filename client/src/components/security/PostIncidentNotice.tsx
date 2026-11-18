import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  KeyRound,
  LockKeyhole,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { apiClient } from '../../api/client';
import './post-incident-notice.css';

const NOTICE_VERSION = 'security-update-2026-11';
const STORAGE_PREFIX = 'gfix-notice-ack';

type NoticePage = {
  icon: typeof ShieldCheck;
  label: string;
  title: string;
  description: string;
};

const pages: NoticePage[] = [
  {
    icon: ShieldCheck,
    label: 'Service update',
    title: 'The portal is back online.',
    description:
      'We temporarily paused access while we secured our source-code and deployment connections. The portal has now been restored on the new GFix Digital organization.',
  },
  {
    icon: LockKeyhole,
    label: 'Staying protected',
    title: 'Security is a shared responsibility.',
    description:
      'A few careful habits help protect your account, your work, and the rest of the team.',
  },
  {
    icon: Check,
    label: 'Thank you',
    title: 'We are sorry for the interruption.',
    description:
      'Thank you for your patience while we completed this security work. We appreciate your trust and will continue improving how the portal is protected.',
  },
];

function acknowledgementKey(userId: string) {
  return `${STORAGE_PREFIX}:${NOTICE_VERSION}:${userId}`;
}

function hasAcknowledged(userId: string) {
  try {
    return window.localStorage.getItem(acknowledgementKey(userId)) === 'acknowledged';
  } catch {
    return false;
  }
}

function saveAcknowledgement(userId: string) {
  try {
    window.localStorage.setItem(acknowledgementKey(userId), 'acknowledged');
  } catch {
    // Storage can be unavailable in privacy-restricted browsers. The user can
    // still continue; the notice may appear again on their next visit.
  }
}

export default function PostIncidentNotice() {
  const { user, isLoading } = useAuth();
  const reduceMotion = useReducedMotion();
  const [pageIndex, setPageIndex] = useState(0);
  const [visibleForUserId, setVisibleForUserId] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const isOpen = !isLoading && !!user && visibleForUserId === user.id;

  useEffect(() => {
    if (isLoading || !user) {
      setVisibleForUserId(null);
      return;
    }

    const userId = user.id;
    let active = true;

    if (hasAcknowledged(userId)) {
      setVisibleForUserId(null);
      return;
    }

    setVisibleForUserId(null);
    void apiClient
      .get<{ acknowledged: boolean }>('/api/profile/notices/security-update-2026-11')
      .then(({ data }) => {
        if (!active) return;
        if (data.acknowledged) {
          saveAcknowledgement(userId);
          setVisibleForUserId(null);
        } else {
          setVisibleForUserId(userId);
        }
      })
      .catch(() => {
        // If the status check is temporarily unavailable, show the notice and
        // retain a local acknowledgement so it never blocks portal access.
        if (active) setVisibleForUserId(userId);
      });

    return () => {
      active = false;
    };
  }, [isLoading, user]);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  useEffect(() => {
    setPageIndex(0);
  }, [user?.id]);

  if (!user) return null;

  const page = pages[pageIndex];
  const PageIcon = page.icon;
  const isLastPage = pageIndex === pages.length - 1;

  const finish = async () => {
    if (finishing) return;
    setFinishing(true);
    try {
      await apiClient.post('/api/profile/notices/security-update-2026-11/acknowledge');
    } catch {
      // Local acknowledgement remains a safe fallback when the network drops
      // at the final step. The server will be tried again on another device.
    } finally {
      saveAcknowledgement(user.id);
      setVisibleForUserId(null);
      setFinishing(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="security-notice"
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.2 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="security-notice-title"
          aria-describedby="security-notice-description"
        >
          <div className="security-notice__backdrop" aria-hidden="true" />

          <motion.section
            className="security-notice__panel"
            initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.99 }}
            transition={{ duration: reduceMotion ? 0 : 0.34, ease: [0.16, 1, 0.3, 1] }}
          >
            <header className="security-notice__header">
              <picture className="security-notice__brand">
                <source media="(prefers-color-scheme: dark)" srcSet="/Logo%202%20Black%20Theme.png" />
                <img src="/Logo%202%20White%20Theme.png" alt="GFix Digital" />
              </picture>
              <span className="security-notice__secure-label">
                <ShieldCheck size={15} aria-hidden="true" />
                Secure portal notice
              </span>
            </header>

            <div className="security-notice__progress" aria-label={`Page ${pageIndex + 1} of ${pages.length}`}>
              {pages.map((item, index) => (
                <span
                  key={item.label}
                  className={index <= pageIndex ? 'is-complete' : undefined}
                  aria-hidden="true"
                />
              ))}
            </div>

            <div className="security-notice__viewport">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={pageIndex}
                  className="security-notice__content"
                  aria-live="polite"
                  initial={reduceMotion ? false : { opacity: 0, x: 18 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, x: -18 }}
                  transition={{ duration: reduceMotion ? 0 : 0.24, ease: [0.16, 1, 0.3, 1] }}
                >
                  <div className="security-notice__icon" aria-hidden="true">
                    <PageIcon size={27} strokeWidth={1.8} />
                  </div>
                  <p className="security-notice__eyebrow">{page.label}</p>
                  <h1 id="security-notice-title">{page.title}</h1>
                  <p id="security-notice-description" className="security-notice__description">
                    {page.description}
                  </p>

                  {pageIndex === 0 && (
                    <div className="security-notice__status">
                      <span aria-hidden="true" />
                      <div>
                        <strong>Normal access restored</strong>
                        <p>You can use your usual dashboard, tasks, projects, and messages.</p>
                      </div>
                    </div>
                  )}

                  {pageIndex === 1 && (
                    <div className="security-notice__guidance">
                      <article>
                        <KeyRound size={19} aria-hidden="true" />
                        <div>
                          <strong>Use a unique password</strong>
                          <p>Do not reuse your portal password on another website.</p>
                        </div>
                      </article>
                      <article>
                        <ShieldCheck size={19} aria-hidden="true" />
                        <div>
                          <strong>Enable two-step verification</strong>
                          <p>Protect your work email and connected accounts with 2FA.</p>
                        </div>
                      </article>
                      <article>
                        <TriangleAlert size={19} aria-hidden="true" />
                        <div>
                          <strong>Report unusual activity</strong>
                          <p>Never share a password or verification code. Report unexpected login messages immediately.</p>
                        </div>
                      </article>
                    </div>
                  )}

                  {pageIndex === 2 && (
                    <div className="security-notice__commitment">
                      <ShieldCheck size={20} aria-hidden="true" />
                      <p>
                        We are strengthening account access, repository permissions, secret rotation, and deployment reviews to reduce future risk.
                      </p>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            <footer className="security-notice__footer">
              <button
                type="button"
                className="security-notice__button security-notice__button--secondary"
                onClick={() => setPageIndex((current) => Math.max(0, current - 1))}
                disabled={pageIndex === 0 || finishing}
              >
                <ArrowLeft size={17} aria-hidden="true" />
                Back
              </button>

              <span className="security-notice__page-count" aria-hidden="true">
                {pageIndex + 1} / {pages.length}
              </span>

              <button
                type="button"
                className="security-notice__button security-notice__button--primary"
                onClick={() => (isLastPage ? void finish() : setPageIndex((current) => current + 1))}
                disabled={finishing}
                autoFocus={pageIndex === 0}
              >
                {finishing ? 'Saving...' : isLastPage ? 'Continue to portal' : 'Continue'}
                {isLastPage ? <Check size={17} aria-hidden="true" /> : <ArrowRight size={17} aria-hidden="true" />}
              </button>
            </footer>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
