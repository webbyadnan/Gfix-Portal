import { useContext, useLayoutEffect } from 'react';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import { PageMetaContext } from './AppLayout';

/**
 * The chat pages fill the viewport and manage their own scrolling, so they
 * clear the shell's default page padding and overflow. Shared by the CEO,
 * Leader and Team chat routes, which are otherwise identical.
 */
export const CHAT_MAIN_STYLE: React.CSSProperties = {
  padding: 0,
  overflow: 'hidden',
  display: 'flex',
  flexDirection: 'column',
};

interface PageShellProps {
  /** Page title shown in the topbar. */
  title: string;
  /** Optional breadcrumb parent segment. */
  parent?: string;
  /**
   * Overrides on the scroll container. Only the chat pages need this — they
   * take over the full viewport and manage their own scrolling.
   *
   * Prefer a module-level constant (see CHAT_MAIN_STYLE) over an inline object.
   * AppLayout compares this by value so an inline object cannot cause a render
   * loop, but a stable reference skips the comparison entirely.
   */
  mainStyle?: React.CSSProperties;
  /**
   * Extra classes for the scroll container, appended to `page-area`. Used by
   * pages that need their own overflow or padding behaviour (e.g. Tailwind
   * `overflow-x-hidden pb-32`) without replacing the base class.
   */
  mainClassName?: string;
  children: React.ReactNode;
}

/**
 * Declares a page's chrome.
 *
 * Under `AppLayout` — which is every route in the app — this renders no markup
 * of its own. It publishes the title upward and returns its children, so the
 * Sidebar and Topbar owned by the layout persist across navigation instead of
 * being torn down and rebuilt on every route change.
 *
 * Outside a layout it falls back to rendering the full shell itself. That path
 * should not be hit in normal use; it exists so that a route accidentally
 * mounted outside the layout still renders correctly rather than losing its
 * chrome entirely.
 */
export default function PageShell({ title, parent, mainStyle, mainClassName, children }: PageShellProps) {
  const ctx = useContext(PageMetaContext);

  // Layout effect, not a passive one: the title must be in place before the
  // browser paints, or every navigation shows one frame of the previous
  // page's title.
  useLayoutEffect(() => {
    ctx?.setMeta({ title, parent, mainStyle, mainClassName });
  }, [ctx, title, parent, mainStyle, mainClassName]);

  if (ctx) return <>{children}</>;

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title={title} parent={parent} />
        <main className={mainClassName ? `page-area ${mainClassName}` : 'page-area'} style={mainStyle}>
          {children}
        </main>
      </div>
    </div>
  );
}
