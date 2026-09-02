import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion as m, useDragControls } from 'framer-motion';
import { ChevronLeft, Headset, X } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useMyActiveTicket } from '../../hooks/useSupport';
import { DUR, EASE_OUT } from '../../lib/motion';
import type { SupportTicket } from '../../api/support';
import WelcomeScreen from './WelcomeScreen';
import AIChat from './AIChat';
import TicketForm from './TicketForm';
import QueueWaiting from './QueueWaiting';
import LiveChat from './LiveChat';
import StarRating from './StarRating';
import TicketHistory from './TicketHistory';
import './SupportWidget.css';

type Tab = 'help' | 'tickets';
/** Only the screens the user navigates to directly — the rest follow the ticket. */
type View = 'welcome' | 'ai' | 'form';

/** Where the launcher rests, relative to its bottom-right anchor. */
const LAUNCHER_POS_KEY = 'gfix-support-launcher-pos';

function clampLauncherPos(p: { x: number; y: number }): { x: number; y: number } {
  if (typeof window === 'undefined') return { x: 0, y: 0 };
  const width = window.innerWidth;
  const height = window.innerHeight;
  // Launcher is 54px wide/high with 24px right/bottom CSS offset.
  // Inset limit: 12px from screen edges.
  const minX = -(width - 90);
  const maxX = 12;
  const minY = -(height - 90);
  const maxY = 12;

  const safeX = Math.max(minX, Math.min(maxX, Number.isFinite(p.x) ? p.x : 0));
  const safeY = Math.max(minY, Math.min(maxY, Number.isFinite(p.y) ? p.y : 0));
  return { x: safeX, y: safeY };
}

function loadLauncherPos(): { x: number; y: number } {
  try {
    const raw = localStorage.getItem(LAUNCHER_POS_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (typeof p?.x === 'number' && typeof p?.y === 'number') {
        return clampLauncherPos(p);
      }
    }
  } catch {
    /* Corrupt value — fall back to the default corner. */
  }
  return { x: 0, y: 0 };
}

/**
 * Floating Support & Help widget, mounted once by AppLayout so it survives
 * navigation.
 *
 * Which screen shows is derived from the user's open ticket rather than held in
 * local state: an agent accepting or closing the chat happens on another
 * machine, and the realtime update has to be able to move the user forward.
 */
export default function SupportWidget() {
  const { user } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('help');
  const [view, setView] = useState<View>('welcome');
  const [aiContext, setAiContext] = useState<string | undefined>();
  const [dragging, setDragging] = useState(false);

  // Persisted so the launcher stays where the user parked it. The whole point
  // of dragging is getting it off something it was covering, and that would be
  // undone by every reload otherwise.
  const [pos, setPos] = useState(loadLauncherPos);
  const dragControls = useDragControls();
  const constraintsRef = useRef<HTMLDivElement>(null);

  // Keep launcher strictly within visible screen bounds on window resize
  useEffect(() => {
    const handleResize = () => {
      setPos((prev) => clampLauncherPos(prev));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // The just-closed ticket awaiting a rating. Held here because the server's
  // "active ticket" endpoint stops returning a ticket the moment it closes.
  const [pendingRating, setPendingRating] = useState<SupportTicket | null>(null);
  const prevTicket = useRef<SupportTicket | null>(null);

  // Poll only while the panel is open — a closed widget shouldn't cost the
  // portal a background request on every page.
  const { data: activeTicket } = useMyActiveTicket(open && !!user);

  useEffect(() => {
    const prev = prevTicket.current;
    // A live chat that disappeared from "active" ended. Cancelled-while-waiting
    // tickets never had an agent, so there is nothing to rate.
    if (prev && !activeTicket && prev.status === 'IN_PROGRESS' && prev.assignedTo) {
      setPendingRating(prev);
      setOpen(true); // Surface the rating even if they had closed the panel.
    }
    prevTicket.current = activeTicket ?? null;
  }, [activeTicket]);

  // Hidden on the Support Dashboard itself. The floating button sat directly
  // over the agent's reply box there, and an agent working the queue has no
  // use for a button that raises a support ticket.
  if (!user || location.pathname.startsWith('/support-dashboard')) return null;

  const showBack = tab === 'help' && (view === 'ai' || view === 'form') && !activeTicket && !pendingRating;

  const reset = () => {
    setView('welcome');
    setAiContext(undefined);
  };

  const headerTitle = () => {
    if (tab === 'tickets') return 'My Tickets';
    if (pendingRating) return 'Chat Ended';
    if (activeTicket?.status === 'IN_PROGRESS') return activeTicket.subject;
    if (activeTicket?.status === 'WAITING') return "You're in the queue";
    if (view === 'ai') return 'AI Assistant';
    if (view === 'form') return 'Submit a Support Request';
    return 'Support & Help';
  };

  // The live chat and AI chat manage their own scrolling, so the body padding
  // would fight them.
  const flush =
    tab === 'help' &&
    !pendingRating &&
    (activeTicket?.status === 'IN_PROGRESS' || view === 'ai');

  const renderHelp = () => {
    if (pendingRating) {
      return (
        <StarRating
          ticket={pendingRating}
          onDone={() => {
            setPendingRating(null);
            reset();
          }}
        />
      );
    }
    if (activeTicket?.status === 'IN_PROGRESS') return <LiveChat ticket={activeTicket} />;
    if (activeTicket?.status === 'WAITING') return <QueueWaiting ticket={activeTicket} />;

    if (view === 'ai') {
      return (
        <AIChat
          onEscalate={(transcript) => {
            setAiContext(transcript);
            setView('form');
          }}
        />
      );
    }
    if (view === 'form') {
      return <TicketForm aiContext={aiContext} onSubmitted={reset} />;
    }
    return <WelcomeScreen onAskAi={() => setView('ai')} onLiveSupport={() => setView('form')} />;
  };

  return (
    <>
      {/* Drag bounds. Fixed and non-interactive so it never intercepts clicks;
          it exists only to stop the launcher being thrown off-screen. */}
      <div
        ref={constraintsRef}
        style={{ position: 'fixed', inset: 12, pointerEvents: 'none', zIndex: 0 }}
        aria-hidden
      />

      <m.button
        className="sw-launcher"
        style={{ right: 24, bottom: 24 }}
        drag
        dragControls={dragControls}
        dragConstraints={constraintsRef}
        dragMomentum={false}
        dragElastic={0.08}
        animate={{ x: pos.x, y: pos.y }}
        onDragStart={() => setDragging(true)}
        onDragEnd={(_e, info) => {
          const next = clampLauncherPos({
            x: pos.x + info.offset.x,
            y: pos.y + info.offset.y,
          });
          setPos(next);
          try {
            localStorage.setItem(LAUNCHER_POS_KEY, JSON.stringify(next));
          } catch {
            /* Private mode — position simply won't persist. */
          }
          // Cleared on the next tick so the click that ends a drag doesn't also
          // toggle the panel.
          setTimeout(() => setDragging(false), 0);
        }}
        onDoubleClick={() => {
          const resetPos = { x: 0, y: 0 };
          setPos(resetPos);
          try {
            localStorage.setItem(LAUNCHER_POS_KEY, JSON.stringify(resetPos));
          } catch {
            /* Private mode */
          }
        }}
        onClick={() => {
          if (dragging) return;
          setOpen((o) => !o);
        }}
        whileTap={{ scale: 0.92 }}
        whileHover={{ scale: 1.06 }}
        transition={{ duration: DUR.fast, ease: EASE_OUT }}
        aria-label="Support & Help"
        title="Support & Help — drag to move (double-click to reset)"
        type="button"
      >
        {/* Radar sweep: a slow pulse that reads as "listening" without the
            attention cost of a spinner. */}
        {!open && (
          <m.span
            className="sw-launcher-ring"
            animate={{ scale: [1, 1.45], opacity: [0.5, 0] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeOut' }}
          />
        )}
        <m.span
          animate={{ rotate: open ? 90 : 0 }}
          transition={{ duration: DUR.med, ease: EASE_OUT }}
          style={{ display: 'inline-flex' }}
        >
          {open ? <X size={20} /> : <Headset size={20} />}
        </m.span>
        {!open && activeTicket && (
          <m.span
            className="sw-launcher-dot"
            animate={{ scale: [1, 1.2, 1] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
          />
        )}
      </m.button>

      <AnimatePresence>
        {open && (
          <>
            {/* Phone-only scrim (CSS-gated). A second way to dismiss, which
                matters because the panel no longer fills the screen. */}
            <m.div
              className="sw-scrim"
              onClick={() => setOpen(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: DUR.fast }}
            />

            <m.div
              className="sw-panel"
              role="dialog"
              aria-label="Support and Help"
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              transition={{ duration: DUR.slow, ease: EASE_OUT }}
            >
              <div className="sw-header">
                {showBack && (
                  <button className="sw-iconbtn" onClick={reset} aria-label="Back" type="button">
                    <ChevronLeft size={18} />
                  </button>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p className="sw-header-title">{headerTitle()}</p>
                  {activeTicket && tab === 'help' && !pendingRating && (
                    <p className="sw-header-sub sw-mono">{activeTicket.ticketNumber}</p>
                  )}
                </div>
                <button className="sw-iconbtn" onClick={() => setOpen(false)} aria-label="Close" type="button">
                  <X size={18} />
                </button>
              </div>

              <div className="sw-tabs">
                {(['help', 'tickets'] as Tab[]).map((t) => (
                  <button
                    key={t}
                    className="sw-tab"
                    data-active={tab === t}
                    onClick={() => setTab(t)}
                    type="button"
                    style={{ position: 'relative' }}
                  >
                    {t === 'help' ? 'Ask Help' : 'My Tickets'}
                    {tab === t && (
                      // Shared layoutId slides the underline between tabs
                      // instead of it blinking out and back in.
                      <m.span
                        layoutId="sw-tab-underline"
                        style={{
                          position: 'absolute',
                          left: 0,
                          right: 0,
                          bottom: -1,
                          height: 2,
                          background: 'var(--accent)',
                        }}
                        transition={{ duration: DUR.med, ease: EASE_OUT }}
                      />
                    )}
                  </button>
                ))}
              </div>

              <div className={`sw-body${flush ? ' sw-body--flush' : ''}`}>
                <AnimatePresence mode="wait">
                  <m.div
                    key={`${tab}-${view}-${activeTicket?.status ?? 'none'}-${pendingRating ? 'rate' : ''}`}
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    transition={{ duration: DUR.med, ease: EASE_OUT }}
                    style={{ height: '100%' }}
                  >
                    {tab === 'help' ? renderHelp() : <TicketHistory />}
                  </m.div>
                </AnimatePresence>
              </div>
            </m.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
