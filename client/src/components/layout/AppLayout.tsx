import { Suspense, createContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import SupportWidget from '../SupportWidget/SupportWidget';
import IndependenceIntro from '../independence/IndependenceIntro';

export interface PageMeta {
  title: string;
  parent?: string;
  mainStyle?: React.CSSProperties;
  /** Appended to `page-area` on the scroll container. */
  mainClassName?: string;
}

interface PageMetaContextValue {
  setMeta: (meta: PageMeta) => void;
}

/**
 * Lets the routed page publish its title upward to the persistent Topbar.
 *
 * `App.tsx` uses `<BrowserRouter>` + `<Routes>` — a non-data router — so
 * `useMatches()` and route `handle` are unavailable. A context publisher is the
 * only way to carry per-page metadata short of migrating to
 * `createBrowserRouter`.
 *
 * `null` when a page renders outside the layout, which is what lets PageShell
 * fall back to rendering its own chrome.
 */
export const PageMetaContext = createContext<PageMetaContextValue | null>(null);

function shallowEqualStyle(a?: React.CSSProperties, b?: React.CSSProperties) {
  if (a === b) return true;
  if (!a || !b) return false;
  const ka = Object.keys(a) as (keyof React.CSSProperties)[];
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => a[k] === b[k]);
}

function PageFallback() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, padding: 32, color: 'var(--text-muted)' }}>
      Loading…
    </div>
  );
}

/**
 * Persistent application shell.
 *
 * The point of this component is what it does NOT do: unmount. Previously every
 * page rendered its own Sidebar and Topbar, so both were torn down and rebuilt
 * on every navigation, re-running the unread-count and notification queries
 * each time. Here they mount once and survive route changes.
 */
export default function AppLayout() {
  const [meta, setMeta] = useState<PageMeta>({ title: '' });
  const location = useLocation();
  const scrollRef = useRef<HTMLElement>(null);

  // The scroll container now persists across navigations, so it has to be reset
  // explicitly — otherwise a new page opens at the previous page's offset.
  // Layout effect, not passive: a passive one runs after paint, showing one
  // frame of the new page already scrolled.
  //
  // This matches the previous behaviour exactly (each page used to build a
  // fresh scroll container, so it always started at zero). It does mean the
  // back button will not restore scroll position — that was already the case.
  useLayoutEffect(() => {
    scrollRef.current?.scrollTo(0, 0);
  }, [location.pathname]);

  // Identity-stable so publishing a title never re-renders the whole subtree.
  // The equality bail-out is load-bearing, not an optimisation: a page passing
  // an inline `mainStyle={{...}}` object would otherwise publish a new value on
  // every render, re-render the layout, and loop forever.
  const ctx = useMemo<PageMetaContextValue>(
    () => ({
      setMeta: (next) =>
        setMeta((prev) =>
          prev.title === next.title &&
          prev.parent === next.parent &&
          prev.mainClassName === next.mainClassName &&
          shallowEqualStyle(prev.mainStyle, next.mainStyle)
            ? prev
            : next,
        ),
    }),
    [],
  );

  return (
    <PageMetaContext.Provider value={ctx}>
      <div className="app-shell">
        <Sidebar />
        <div className="main-content">
          <Topbar title={meta.title} parent={meta.parent} />
          <main
            className={meta.mainClassName ? `page-area ${meta.mainClassName}` : 'page-area'}
            ref={scrollRef}
            style={meta.mainStyle}
          >
            {/* Scoped inside the shell so a lazy page chunk loading no longer
                blanks the entire window — the chrome stays put. */}
            <Suspense fallback={<PageFallback />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
        {/* Outside <main> so it floats over the page and, like the rest of the
            shell, never unmounts on navigation — an open support chat survives
            the user moving between pages. */}
        <SupportWidget />
        {/* Seasonal opening sequence. Mounted here rather than in App.tsx so it
            covers every authenticated panel (CEO, MD, Leader, Co-Leader, Team,
            OM, Sub-OM, Support) from one place while never appearing over the
            login screen, which renders outside this shell. Self-gating: renders
            null on any day that isn't 14 August, and once per session. */}
        <IndependenceIntro />
      </div>
    </PageMetaContext.Provider>
  );
}
