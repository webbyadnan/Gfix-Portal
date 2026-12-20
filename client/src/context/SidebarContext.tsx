import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { UISound } from '../lib/animatedUi';

const STORAGE_KEY = 'gfix-sidebar-collapsed';

interface SidebarContextValue {
  collapsed: boolean;
  toggle: () => void;
  setCollapsed: (v: boolean) => void;
}

const SidebarContext = createContext<SidebarContextValue | null>(null);

function readStored(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Desktop sidebar collapse state.
 *
 * Lives above the router so that every page — all of which currently render
 * their own `<Sidebar />` — observes the same value without needing to be
 * touched. The initial value is also applied pre-paint by the boot script in
 * index.html (as `data-sidebar` on <html>), so a collapsed-by-preference user
 * never sees the 240px→64px snap on load.
 */
export function SidebarProvider({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsedState] = useState(readStored);

  // Mirror onto <html> so CSS can style pre-hydration state and post-hydration
  // state through the same selector.
  useEffect(() => {
    const root = document.documentElement;
    if (collapsed) root.dataset.sidebar = 'collapsed';
    else delete root.dataset.sidebar;
  }, [collapsed]);

  const setCollapsed = useCallback((v: boolean) => {
    setCollapsedState(v);
    try {
      localStorage.setItem(STORAGE_KEY, String(v));
    } catch {
      /* Non-fatal — the state still applies for this session. */
    }
  }, []);

  const toggle = useCallback(() => {
    UISound.fold(collapsed);
    setCollapsed(!collapsed);
  }, [collapsed, setCollapsed]);

  // Ctrl/Cmd+B, matching the ⌘K convention already used by CommandPalette.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key?.toLowerCase() === 'b' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        toggle();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [toggle]);

  const value = useMemo(
    () => ({ collapsed, toggle, setCollapsed }),
    [collapsed, toggle, setCollapsed],
  );

  return <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>;
}

export function useSidebar(): SidebarContextValue {
  const ctx = useContext(SidebarContext);
  if (!ctx) throw new Error('useSidebar must be used within a SidebarProvider');
  return ctx;
}
