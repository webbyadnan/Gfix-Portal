import { useEffect, useState, useCallback } from 'react';

// The beforeinstallprompt event, kept at module scope so it survives component
// remounts (the browser fires it once, early).
let deferredPrompt: any = null;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function isStandalonePWA(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    // iOS Safari exposes this instead of display-mode.
    (navigator as any).standalone === true
  );
}

export function isIOSDevice(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) && !(window as any).MSStream;
}

// Central hook for the install experience.
// - Android/desktop Chrome: `canInstall` becomes true and `promptInstall()`
//   triggers the native install dialog.
// - iOS Safari: no beforeinstallprompt exists — install is manual, so callers
//   fall back to showing the "Add to Home Screen" instructions (`isIOS`).
export function useInstallPrompt() {
  const [canInstall, setCanInstall] = useState(!!deferredPrompt);
  const [installed, setInstalled] = useState(isStandalonePWA());

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      deferredPrompt = e as BeforeInstallPromptEvent;
      setCanInstall(true);
    };
    const onInstalled = () => {
      deferredPrompt = null;
      setCanInstall(false);
      setInstalled(true);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    deferredPrompt = null;
    setCanInstall(false);
    return outcome;
  }, []);

  return {
    canInstall,          // native install available (Chrome/Android/desktop)
    installed,           // already running as an installed PWA
    isIOS: isIOSDevice(),
    promptInstall,
  };
}
