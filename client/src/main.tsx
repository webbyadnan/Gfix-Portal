import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { initAnimatedUi } from './lib/animatedUi';

initAnimatedUi();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Register the service worker in production for fast repeat loads and offline
// navigation. The cache version in sw.js is rotated with each shell change.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service workers are a progressive enhancement; the portal still works
      // normally if registration is unavailable.
    });
  });
}
