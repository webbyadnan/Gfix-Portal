import React from 'react';
import ReactDOM from 'react-dom/client';
import MaintenancePage from './pages/maintenance/MaintenancePage';
import './pages/maintenance/maintenance.css';

document.getElementById('boot-splash')?.remove();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <MaintenancePage />
  </React.StrictMode>
);

// Retire the old offline portal shell during the maintenance window. The
// maintenance bundle itself does not persist credentials or call portal APIs.
if ('serviceWorker' in navigator) {
  void navigator.serviceWorker.getRegistrations().then((registrations) =>
    Promise.all(registrations.map((registration) => registration.unregister())),
  );
}

if ('caches' in window) {
  void caches.keys().then((keys) =>
    Promise.all(
      keys
        .filter((key) => key.startsWith('gfix-portal-'))
        .map((key) => caches.delete(key)),
    ),
  );
}
