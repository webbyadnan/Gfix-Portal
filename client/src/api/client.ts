// api/client.ts — ALL fetch calls go through this. Import from here, never use fetch() directly.
import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';
const EXPO_BASE_URL = import.meta.env.PROD
  ? (import.meta.env.VITE_EXPO_API_URL || 'https://gfix-portal-backend.vercel.app')
  : BASE_URL;

export const apiClient = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

// Expo can deploy independently from the persistent Railway API. Keeping a
// dedicated production origin prevents a queued Railway deployment from
// hiding the project or blocking its workflows.
export const expoApiClient = axios.create({
  baseURL: EXPO_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

const clients = [apiClient, expoApiClient];

// Attach JWT and Timezone Offset on every request
clients.forEach(client => client.interceptors.request.use((config) => {
  const token = localStorage.getItem('gfix_token') || sessionStorage.getItem('gfix_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  config.headers['x-timezone-offset'] = new Date().getTimezoneOffset().toString();
  return config;
}));

// On 401 → clear token and redirect to login; on 503 → show maintenance overlay
clients.forEach(client => client.interceptors.response.use(
  (res) => res,
  (err) => {
    const isAuthRequest = err.config?.url?.includes('/auth/login') || err.config?.url?.includes('/auth/accept-invite');
    const onAuthPage = window.location.pathname === '/login' || window.location.pathname.startsWith('/accept-invite');

    const authCode = err.response?.data?.code;
    if (err.response?.status === 401 && ['SESSION_INVALID', 'SESSION_MISSING', 'ACCOUNT_SUSPENDED'].includes(authCode) && !isAuthRequest && !onAuthPage) {
      localStorage.removeItem('gfix_token');
      localStorage.removeItem('gfix_user');
      // A suspended account gets the real reason. Without this the forced
      // logout is indistinguishable from an expired session, and the user
      // just keeps trying to sign back in.
      const suspended = err.response?.data?.code === 'ACCOUNT_SUSPENDED';
      window.location.href = suspended ? '/login?suspended=1' : '/login';
    }

    if (err.response?.status === 503 && err.response?.data?.maintenance === true) {
      if (!document.getElementById('maintenance-overlay')) {
        const overlay = document.createElement('div');
        overlay.id = 'maintenance-overlay';
        overlay.style.position = 'fixed';
        overlay.style.inset = '0';
        overlay.style.background = '#0a0a0c';
        overlay.style.color = '#ffffff';
        overlay.style.display = 'flex';
        overlay.style.flexDirection = 'column';
        overlay.style.alignItems = 'center';
        overlay.style.justifyContent = 'center';
        overlay.style.zIndex = '99999';
        overlay.style.fontFamily = 'Inter, system-ui, sans-serif';
        overlay.style.padding = '20px';
        overlay.style.textAlign = 'center';
        overlay.innerHTML = `
          <div style="max-width: 480px; display: flex; flex-direction: column; align-items: center; gap: 24px;">
            <div style="background: rgba(239, 68, 68, 0.1); border: 1px solid rgba(239, 68, 68, 0.25); border-radius: 50%; width: 64px; height: 64px; display: flex; align-items: center; justify-content: center;">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>
              </svg>
            </div>
            <h1 style="font-size: 24px; font-weight: 700; margin: 0; color: #f4f4f5; letter-spacing: -0.02em;">Scheduled Maintenance</h1>
            <p style="font-size: 14px; color: #a1a1aa; line-height: 1.6; margin: 0;">
              The portal is undergoing database upgrades to improve reliability and speed. Access will be restored shortly.
            </p>
            <div style="background: #18181b; border: 1px solid #27272a; border-radius: 8px; padding: 12px 16px; width: 100%; box-sizing: border-box;">
              <span style="font-size: 12px; color: #71717a; font-weight: 500;">Status: </span>
              <span style="font-size: 12px; color: #f43f5e; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em;">Database Migrating</span>
            </div>
          </div>
        `;
        document.body.appendChild(overlay);
      }
    }

    return Promise.reject(err);
  }
));

