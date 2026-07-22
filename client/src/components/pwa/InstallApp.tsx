import { useEffect, useState } from 'react';
import { Download, Share, Plus, X, Check, Smartphone, BellRing } from 'lucide-react';
import { useInstallPrompt, isIOSDevice, isStandalonePWA } from '../../hooks/useInstallPrompt';
import { isPushSupported, ensurePushSubscribed } from '../../lib/push';
import { GModal } from '../ui/GModal';
import { useToast } from '../ui/Toast';

const SEEN_KEY = 'gfix-install-prompt-seen';

// iOS "Add to Home Screen" walkthrough (no native install prompt exists there).
function IOSInstructions({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <GModal open={open} onClose={onClose} title="Install GFix Portal" maxWidth={400}>
      <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.7 }}>
        <p style={{ margin: '0 0 14px' }}>Add the app to your Home Screen to get a full-screen experience and push notifications:</p>
        <ol style={{ margin: 0, paddingLeft: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <li style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ flexShrink: 0, width: 24, height: 24, borderRadius: 6, background: 'var(--accent-muted)', color: 'var(--accent)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12 }}>1</span>
            <span>Tap the <Share size={14} style={{ verticalAlign: 'middle', margin: '0 2px' }} /> <strong>Share</strong> button in Safari's toolbar.</span>
          </li>
          <li style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ flexShrink: 0, width: 24, height: 24, borderRadius: 6, background: 'var(--accent-muted)', color: 'var(--accent)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12 }}>2</span>
            <span>Scroll down and tap <Plus size={14} style={{ verticalAlign: 'middle', margin: '0 2px' }} /> <strong>Add to Home Screen</strong>.</span>
          </li>
          <li style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ flexShrink: 0, width: 24, height: 24, borderRadius: 6, background: 'var(--accent-muted)', color: 'var(--accent)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12 }}>3</span>
            <span>Tap <strong>Add</strong>, then open GFix from your Home Screen and enable notifications.</span>
          </li>
        </ol>
        <p style={{ margin: '16px 0 0', fontSize: 12, color: 'var(--text-tertiary)' }}>Note: on iPhone this must be done in <strong>Safari</strong> — other browsers can't add to the Home Screen.</p>
      </div>
    </GModal>
  );
}

// Reusable button — drop into Profile / Settings. Adapts to the platform.
export function InstallAppButton() {
  const { canInstall, installed, isIOS, promptInstall } = useInstallPrompt();
  const [iosOpen, setIosOpen] = useState(false);
  const toast = useToast();

  if (installed) {
    return (
      <button className="btn btn--ghost" disabled style={{ width: 'auto', gap: 8, opacity: 0.7 }}>
        <Check size={15} /> App installed
      </button>
    );
  }

  const handleClick = async () => {
    if (canInstall) {
      const outcome = await promptInstall();
      if (outcome === 'accepted') toast.success('Installing GFix Portal…');
    } else if (isIOS) {
      setIosOpen(true);
    } else {
      toast.info('To install, open this site in Chrome or Edge, then use the install icon in the address bar.');
    }
  };

  return (
    <>
      <button className="btn btn--primary" onClick={handleClick} style={{ width: 'auto', gap: 8 }}>
        <Download size={15} /> Install App
      </button>
      <IOSInstructions open={iosOpen} onClose={() => setIosOpen(false)} />
    </>
  );
}

// Prominent, always-findable "Enable Notifications" button for the Profile page.
export function EnableNotificationsButton() {
  const [perm, setPerm] = useState<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const iosNeedsInstall = isIOSDevice() && !isStandalonePWA();

  if (perm === 'granted') {
    return (
      <button className="btn btn--ghost" disabled style={{ width: 'auto', gap: 8, opacity: 0.75 }}>
        <BellRing size={15} /> Notifications on
      </button>
    );
  }

  const handleClick = async () => {
    if (iosNeedsInstall) {
      toast.info('On iPhone: add GFix to your Home Screen first (Share → Add to Home Screen), open it from the icon, then tap this again.');
      return;
    }
    if (!isPushSupported()) {
      toast.error("This browser can't receive push notifications.");
      return;
    }
    setBusy(true);
    try {
      const { permission, subscribed } = await ensurePushSubscribed();
      setPerm(permission);
      if (permission === 'denied') toast.error('Notifications are blocked — enable them in your device settings.');
      else if (subscribed) toast.success('Push notifications enabled on this device.');
      else toast.error('Could not register for push. On iPhone, open the app from the Home-Screen icon.');
    } catch (err: any) {
      toast.error('Push setup failed: ' + (err?.message || 'unknown error'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <button className="btn btn--primary" onClick={handleClick} disabled={busy} style={{ width: 'auto', gap: 8 }}>
      <BellRing size={15} /> {busy ? 'Enabling…' : 'Enable Notifications'}
    </button>
  );
}

// One-time bottom banner — shows a single time to eligible users who haven't
// installed yet, then never again (unless localStorage is cleared).
export function InstallPromptPopup() {
  const { canInstall, installed, isIOS, promptInstall } = useInstallPrompt();
  const [visible, setVisible] = useState(false);
  const [iosOpen, setIosOpen] = useState(false);

  useEffect(() => {
    if (installed) return;
    if (localStorage.getItem(SEEN_KEY)) return;
    if (!canInstall && !isIOS) return; // nothing we can offer
    const t = setTimeout(() => setVisible(true), 2500); // let the app settle first
    return () => clearTimeout(t);
  }, [canInstall, installed, isIOS]);

  const dismiss = () => {
    localStorage.setItem(SEEN_KEY, '1');
    setVisible(false);
  };

  const install = async () => {
    if (canInstall) {
      await promptInstall();
    } else if (isIOS) {
      setIosOpen(true);
    }
    dismiss();
  };

  if (!visible) return <IOSInstructions open={iosOpen} onClose={() => setIosOpen(false)} />;

  return (
    <>
      <div className="install-banner" role="dialog" aria-label="Install app">
        <div className="install-banner__icon"><Smartphone size={20} /></div>
        <div className="install-banner__text">
          <strong>Install GFix Portal</strong>
          <span>Full-screen app + notifications, even when it's closed.</span>
        </div>
        <button className="install-banner__cta" onClick={install}>Install</button>
        <button className="install-banner__close" onClick={dismiss} aria-label="Dismiss"><X size={16} /></button>
      </div>
      <IOSInstructions open={iosOpen} onClose={() => setIosOpen(false)} />
    </>
  );
}
