import { useEffect, useState } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import './versionChecker.css';

export default function VersionChecker() {
  const [currentVersion, setCurrentVersion] = useState<string | null>(null);
  const [hasNewVersion, setHasNewVersion] = useState(false);

  useEffect(() => {
    // Fetch initial version
    const checkVersion = async (isInitial = false) => {
      try {
        // Fetch with cache-busting timestamp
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
        // Silently ignore fetch errors (e.g. offline, temp server restart)
        console.debug('Version check failed:', e);
      }
    };

    // Check version immediately on mount
    checkVersion(true);

    // Poll every 30 seconds
    const interval = setInterval(() => {
      checkVersion(false);
    }, 30_000);

    return () => clearInterval(interval);
  }, [currentVersion]);

  if (!hasNewVersion) return null;

  return (
    <div className="version-banner-overlay">
      <div className="version-banner">
        <div className="version-banner__content">
          <div className="version-banner__icon">
            <Sparkles size={18} className="animate-pulse" />
          </div>
          <div className="version-banner__text">
            <h4 className="version-banner__title">Update Available</h4>
            <p className="version-banner__desc">A new version of GFix Portal is ready with new features.</p>
          </div>
        </div>
        <button 
          className="version-banner__btn"
          onClick={() => window.location.reload()}
        >
          <RefreshCw size={14} className="version-banner__btn-icon" />
          <span>Refresh Now</span>
        </button>
      </div>
    </div>
  );
}
