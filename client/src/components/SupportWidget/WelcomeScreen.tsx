import { Bot, Headset } from 'lucide-react';

export default function WelcomeScreen({
  onAskAi,
  onLiveSupport,
}: {
  onAskAi: () => void;
  onLiveSupport: () => void;
}) {
  return (
    <div className="sw-welcome">
      <div>
        <h3>How can we help you?</h3>
        <p>Ask the assistant for a quick answer, or talk to the operations team.</p>
      </div>

      <div className="sw-choices">
        <button className="sw-choice" onClick={onAskAi} type="button">
          <span className="sw-choice-icon"><Bot size={18} /></span>
          <span>
            <span className="sw-choice-title">Ask AI</span>
            <span className="sw-choice-desc">Instant answers about the portal</span>
          </span>
        </button>

        <button className="sw-choice" onClick={onLiveSupport} type="button">
          <span className="sw-choice-icon"><Headset size={18} /></span>
          <span>
            <span className="sw-choice-title">Live Support</span>
            <span className="sw-choice-desc">Chat with an operations manager</span>
          </span>
        </button>
      </div>
    </div>
  );
}
