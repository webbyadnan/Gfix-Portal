// api/client.ts — ALL fetch calls go through this. Import from here, never use fetch() directly.
import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export const apiClient = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT and Timezone Offset on every request
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('gfix_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  config.headers['x-timezone-offset'] = new Date().getTimezoneOffset().toString();
  return config;
});

// On 401 → clear token and redirect to login (except on auth requests and auth pages)
apiClient.interceptors.response.use(
  (res) => res,
  (err) => {
    const isAuthRequest = err.config?.url?.includes('/auth/login') || err.config?.url?.includes('/auth/accept-invite');
    const onAuthPage = window.location.pathname === '/login' || window.location.pathname.startsWith('/accept-invite');

    if (err.response?.status === 401 && !isAuthRequest && !onAuthPage) {
      localStorage.removeItem('gfix_token');
      localStorage.removeItem('gfix_user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);
