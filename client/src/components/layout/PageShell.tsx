import Sidebar from './Sidebar';
import Topbar from './Topbar';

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
   * take over the full viewport and manage their own scrolling, so they zero
   * out the default padding and overflow.
   */
  mainStyle?: React.CSSProperties;
  children: React.ReactNode;
}

/**
 * The standard authenticated page shell.
 *
 * Every page used to hand-roll this same five-element structure — 61 copies
 * across 51 files, with five files repeating it three times for their
 * loading / error / loaded branches. This renders exactly that markup so the
 * conversion is a pure refactor with no visual change.
 *
 * It is deliberately an adapter rather than a router layout: swapping to a
 * real layout route means Sidebar and Topbar stop unmounting on every
 * navigation, but doing both at once would touch all 51 files and the routing
 * table in a single change. Converting call sites first makes that later flip
 * a two-file edit.
 *
 * Note that `App.tsx` uses `<BrowserRouter>`/`<Routes>` — a non-data router —
 * so `useMatches()` and route `handle` are unavailable for carrying the title;
 * it has to come through props or context.
 */
export default function PageShell({ title, parent, mainStyle, children }: PageShellProps) {
  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title={title} parent={parent} />
        <main className="page-area" style={mainStyle}>
          {children}
        </main>
      </div>
    </div>
  );
}
