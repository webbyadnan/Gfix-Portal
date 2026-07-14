import { useEffect, useState } from 'react';
import { RefreshCw, ArrowUpCircle, X } from 'lucide-react';
import './versionChecker.css';

export default function VersionChecker() {
  const [currentVersion, setCurrentVersion] = useState<string | null>(null);
  const [hasNewVersion, setHasNewVersion] = useState(false);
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
            setHasNewVersion(true);
          }
        }
      } catch (e) {
        console.debug('Version check failed:', e);
      }
    };

    checkVersion(true);

    const interval = setInterval(() => {
      checkVersion(false);
    }, 30_000);

    return () => clearInterval(interval);
  }, [currentVersion]);

  if (!hasNewVersion || dismissed) return null;

  return (
    <div className="version-banner-overlay">
      <div className="version-banner" style={{ position: 'relative' }}>
        <button
          className="version-banner__dismiss"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss"
        >
          <X size={12} />
        </button>
        <div className="version-banner__content">
          <div className="version-banner__icon">
            <ArrowUpCircle size={18} />
          </div>
          <div className="version-banner__text">
            <h4 className="version-banner__title">New Update Available</h4>
            <p className="version-banner__desc">Refresh to get the latest version.</p>
          </div>
        </div>
        <button
          className="version-banner__btn"
          onClick={() => window.location.reload()}
        >
          <RefreshCw size={13} className="version-banner__btn-icon" />
          <span>Refresh</span>
        </button>
      </div>
    </div>
  );
}
