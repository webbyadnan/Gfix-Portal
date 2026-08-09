import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Headset } from 'lucide-react';
import {
  useSupportWaitingCount,
  useSupportQueueAlerts,
  useIsSupportAgent,
} from '../../hooks/useSupport';
import { primeSupportAlert } from '../../lib/supportSound';

/**
 * Live support panel for the OM / Sub-OM dashboard.
 *
 * Doubles as the alert host: it is mounted on the page ops staff keep open all
 * day, so the queue subscription and the beep live here rather than on the
 * Support Dashboard, which they only open once something is already waiting.
 */
export default function SupportLiveCard() {
  const navigate = useNavigate();
  const isAgent = useIsSupportAgent();
  const { data: waiting } = useSupportWaitingCount(isAgent);

  useSupportQueueAlerts(waiting, isAgent);

  // Browsers block audio until the page has been interacted with, so the very
  // first alert of a session would otherwise be silent.
  useEffect(() => primeSupportAlert(), []);

  if (!isAgent) return null;

  const busy = (waiting ?? 0) > 0;

  return (
    <motion.button
      type="button"
      onClick={() => navigate('/support-dashboard')}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -2 }}
      className="relative overflow-hidden p-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] hover:border-[var(--border-bright)] shadow-sm hover:shadow-md transition-all group flex items-center gap-5 text-left w-full"
    >
      {/* Ambient wash, amber while people are waiting and green when clear. */}
      <div
        className={`absolute -right-8 -top-8 w-32 h-32 rounded-full blur-2xl opacity-20 group-hover:opacity-40 transition-opacity ${
          busy ? 'bg-amber-500' : 'bg-green-500'
        }`}
      />

      <div className="relative shrink-0">
        <div className="p-3 rounded-2xl bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] shadow-inner">
          <Headset size={22} style={{ color: busy ? '#f59e0b' : '#22c55e' }} />
        </div>
        {busy && (
          // Expanding halo — the card has to be noticeable from across a room.
          <motion.span
            className="absolute inset-0 rounded-2xl border-2 border-amber-500 pointer-events-none"
            animate={{ scale: [1, 1.35], opacity: [0.7, 0] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
          />
        )}
      </div>

      <div className="relative flex flex-col gap-1 flex-1 min-w-0">
        <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
          Live Support
        </span>
        <div className="flex items-baseline gap-2">
          <motion.span
            // Keyed on the count so the number itself animates when it changes.
            key={waiting ?? 'none'}
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="text-3xl font-black text-[var(--text-primary)] tracking-tight"
          >
            {waiting ?? '—'}
          </motion.span>
          <span className="text-[13px] font-medium text-[var(--text-secondary)]">
            {waiting === 1 ? 'user waiting' : 'users waiting'}
          </span>
        </div>
        <span className="text-[11px] font-medium text-[var(--text-tertiary)]">
          {busy ? 'Someone needs help right now' : 'Queue is clear'}
        </span>
      </div>

      <ArrowRight
        size={18}
        className="relative shrink-0 text-[var(--text-tertiary)] group-hover:text-[var(--accent)] group-hover:translate-x-1 transition-all"
      />
    </motion.button>
  );
}
