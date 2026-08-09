/**
 * Alert tone for new support tickets.
 *
 * Synthesised with WebAudio rather than shipping an mp3: no asset to 404, no
 * CSP/media-host concern, no extra request, and it works offline in the PWA.
 * Two short beeps, a rising fifth, which reads as "attention" without the
 * alarm-clock quality of a long tone.
 */

let ctx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as any).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  return ctx;
}

function beep(context: AudioContext, at: number, frequency: number) {
  const osc = context.createOscillator();
  const gain = context.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(frequency, at);

  // Ramped, never stepped: setting gain instantly produces an audible click at
  // both ends of the note.
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(0.14, at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);

  osc.connect(gain).connect(context.destination);
  osc.start(at);
  osc.stop(at + 0.2);
}

/**
 * Plays the alert. Safe to call at any time: browsers refuse to start audio
 * before a user gesture, so this silently does nothing until the agent has
 * interacted with the page at least once.
 */
export function playSupportAlert(): void {
  try {
    const context = getContext();
    if (!context) return;

    // Autoplay policy parks a fresh context in "suspended".
    if (context.state === 'suspended') {
      context.resume().catch(() => {});
    }
    if (context.state !== 'running') return;

    const now = context.currentTime;
    beep(context, now, 660);        // E5
    beep(context, now + 0.22, 990); // B5
  } catch {
    // Audio is a nicety — never let it break the notification path.
  }
}

/**
 * Unlocks audio on the first user gesture so later alerts are actually audible.
 * Mount once on the support dashboard.
 */
export function primeSupportAlert(): () => void {
  const unlock = () => {
    const context = getContext();
    context?.resume().catch(() => {});
  };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
  return () => {
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
}
