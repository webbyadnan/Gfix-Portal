import { useEffect, useState } from 'react';
import { RefreshCw, ArrowUpCircle, X, Plus, Wrench, Minus } from 'lucide-react';
import './versionChecker.css';

interface ReleaseNotes {
  title?: string;
  summary?: string;
  added?: string[];
  fixed?: string[];
  removed?: string[];
}

// Rendered in order. Keeping this a table rather than three copy-pasted blocks
// means an empty section simply doesn't render.
const SECTIONS: { key: keyof ReleaseNotes; label: string; icon: typeof Plus; tone: string }[] = [
  { key: 'added',   label: 'Added',   icon: Plus,   tone: 'vc-sec--added' },
  { key: 'fixed',   label: 'Fixed',   icon: Wrench, tone: 'vc-sec--fixed' },
  { key: 'removed', label: 'Removed', icon: Minus,  tone: 'vc-sec--removed' },
];

export default function VersionChecker() {
  const [currentVersion, setCurrentVersion] = useState<string | null>(null);
  const [hasNewVersion, setHasNewVersion] = useState(false);
  const [notes, setNotes] = useState<ReleaseNotes>({});
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const checkVersion = async (isInitial = false) => {
      try {
        const res = await fetch(`/version.json?t=${Date.now()}`);
        if (!res.ok) return;
        const data = await res.json();
        if (data && data.version) {
          const versionStr = String(data.version);
          if (isInitial) {
            setCurrentVersion(versionStr);
          } else if (currentVersion && versionStr !== currentVersion) {
            // Notes come from the same payload, so they always describe the
            // build being offered rather than whatever shipped last.
            setNotes({
              title: data.title,
              summary: data.summary,
              added: data.added,
              fixed: data.fixed,
              removed: data.removed,
            });
            setHasNewVersion(true);
          }
        }
      } catch (e) {
        console.debug('Version check failed:', e);
      }
    };

    checkVersion(true);
    const interval = setInterval(() => checkVersion(false), 30_000);
    return () => clearInterval(interval);
  }, [currentVersion]);

  if (!hasNewVersion || dismissed) return null;

  const sections = SECTIONS
    .map((s) => ({ ...s, items: (notes[s.key] as string[] | undefined) ?? [] }))
    .filter((s) => s.items.length > 0);

  return (
    <div
      className="vc-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vc-title"
      // Dismissing on backdrop click, same as the old banner's X. The update is
      // an offer, not a blocker — nothing breaks by staying on the old build.
      onClick={() => setDismissed(true)}
    >
      <div className="vc-modal" onClick={(e) => e.stopPropagation()}>
        <button className="vc-modal__close" onClick={() => setDismissed(true)} aria-label="Dismiss">
          <X size={15} />
        </button>

        <div className="vc-modal__head">
          <span className="vc-modal__icon"><ArrowUpCircle size={22} /></span>
          <div>
            <h2 className="vc-modal__title" id="vc-title">{notes.title || 'Update available'}</h2>
            <p className="vc-modal__sub">
              {notes.summary || 'A new version of the portal is ready.'}
            </p>
          </div>
        </div>

        {sections.length > 0 && (
          <div className="vc-modal__body">
            {sections.map(({ key, label, icon: Icon, tone, items }) => (
              <section key={key} className={`vc-sec ${tone}`}>
                <h3 className="vc-sec__label"><Icon size={12} /> {label}</h3>
                <ul className="vc-sec__list">
                  {items.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              </section>
            ))}
          </div>
        )}

        <div className="vc-modal__foot">
          <button className="vc-modal__later" onClick={() => setDismissed(true)}>
            Later
          </button>
          <button className="vc-modal__refresh" onClick={() => window.location.reload()}>
            <RefreshCw size={14} />
            <span>Refresh now</span>
          </button>
        </div>
      </div>
    </div>
  );
}
