import { useEffect } from 'react';

export default function MaintenancePage() {
  useEffect(() => {
    document.title = 'GFix Portal — Security maintenance';
  }, []);

  return (
    <main className="maintenance-shell" id="main-content">
      <div className="maintenance-grid" aria-hidden="true" />
      <section className="maintenance-panel" aria-labelledby="maintenance-title">
        <header className="maintenance-header">
          <img
            className="maintenance-logo"
            src="/Logo%202%20Black%20Theme.png"
            alt="GFix"
          />
          <div className="maintenance-status" role="status">
            <span className="maintenance-status-dot" />
            Security maintenance active
          </div>
        </header>

        <div className="maintenance-copy">
          <p className="maintenance-kicker">Portal access is temporarily paused</p>
          <h1 id="maintenance-title">We’re securing the GFix Portal.</h1>
          <p className="maintenance-lead">
            Our team is completing an urgent security and infrastructure update.
            The portal is unavailable on every device while this work is in progress.
            Access will return only after all protection checks are complete.
          </p>

          <aside className="maintenance-advisory" aria-label="Security advice">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3.25 20 6.6v5.15c0 4.8-3.15 7.9-8 9-4.85-1.1-8-4.2-8-9V6.6l8-3.35Z" />
              <path d="m8.8 12.15 2.1 2.1 4.45-4.5" />
            </svg>
            <div>
              <strong>Do not enter your portal credentials right now.</strong>
              <span>
                Wait for the official restoration notice through your usual GFix
                communication channel.
              </span>
            </div>
          </aside>
        </div>

        <footer className="maintenance-footer">
          <span>GFix Digital Operations</span>
          <time dateTime="2026-11-18">18 November 2026</time>
        </footer>
      </section>
    </main>
  );
}
