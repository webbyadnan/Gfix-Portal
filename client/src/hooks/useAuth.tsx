import { useEffect, createContext, useContext, useState, type ReactNode } from 'react';
import type { AuthUser } from '../types';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  login: (token: string, user: AuthUser, remember?: boolean) => void;
  logout: () => void;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

import { connectSocket, disconnectSocket } from '../lib/socketClient';
import { apiClient } from '../api/client';
import { setTimeFormatPreference } from '../lib/timeFormat';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Keep the shared formatter in sync before any child renders a time.
  setTimeFormatPreference(user?.timeFormat);

  useEffect(() => {
    const savedToken = localStorage.getItem('gfix_token') || sessionStorage.getItem('gfix_token');
    const savedUser = localStorage.getItem('gfix_user') || sessionStorage.getItem('gfix_user');

    const syncProfile = async () => {
      try {
        const { data: latestUser } = await apiClient.get('/api/profile/me');
        const mergedUser = {
          ...JSON.parse(savedUser || '{}'),
          ...latestUser,
        };
        localStorage.setItem('gfix_user', JSON.stringify(mergedUser));
        setUser(mergedUser);
      } catch (err) {
        console.error('Failed to sync profile', err);
      } finally {
        setIsLoading(false);
      }
    };

    if (savedToken) {
      setToken(savedToken);
      if (savedUser) {
        setUser(JSON.parse(savedUser));
      }
      connectSocket(savedToken);
      syncProfile();
    } else {
      setIsLoading(false);
    }
  }, []);

  const login = (newToken: string, newUser: AuthUser, remember = true) => {
    const storage = remember ? localStorage : sessionStorage;
    storage.setItem('gfix_token', newToken);
    storage.setItem('gfix_user', JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
    connectSocket(newToken);
  };

  const logout = () => {
    localStorage.removeItem('gfix_token');
    localStorage.removeItem('gfix_user');
    sessionStorage.removeItem('gfix_token');
    sessionStorage.removeItem('gfix_user');
    setToken(null);
    setUser(null);
    disconnectSocket();
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
