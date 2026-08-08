import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Headset, X } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useMyActiveTicket } from '../../hooks/useSupport';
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
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('help');
  const [view, setView] = useState<View>('welcome');
  const [aiContext, setAiContext] = useState<string | undefined>();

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
    }
    prevTicket.current = activeTicket ?? null;
  }, [activeTicket]);

  if (!user) return null;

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
      <button
        className="sw-launcher"
        onClick={() => setOpen((o) => !o)}
        aria-label="Support & Help"
        title="Support & Help"
        type="button"
      >
        {open ? <X size={20} /> : <Headset size={20} />}
        {!open && activeTicket && <span className="sw-launcher-dot" />}
      </button>

      {open && (
        <div className="sw-panel" role="dialog" aria-label="Support and Help">
          <div className="sw-header">
            {showBack && (
              <button className="sw-iconbtn" onClick={reset} aria-label="Back" type="button">
                <ChevronLeft size={18} />
              </button>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <p className="sw-header-title">{headerTitle()}</p>
              {activeTicket && tab === 'help' && !pendingRating && (
                <p className="sw-header-sub">{activeTicket.ticketNumber}</p>
              )}
            </div>
            <button className="sw-iconbtn" onClick={() => setOpen(false)} aria-label="Close" type="button">
              <X size={18} />
            </button>
          </div>

          <div className="sw-tabs">
            <button className="sw-tab" data-active={tab === 'help'} onClick={() => setTab('help')} type="button">
              Ask Help
            </button>
            <button className="sw-tab" data-active={tab === 'tickets'} onClick={() => setTab('tickets')} type="button">
              My Tickets
            </button>
          </div>

          <div className={`sw-body${flush ? ' sw-body--flush' : ''}`}>
            {tab === 'help' ? renderHelp() : <TicketHistory />}
          </div>
        </div>
      )}
    </>
  );
}
