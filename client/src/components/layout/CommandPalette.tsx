import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Command } from 'cmdk';
import {
  Search, CheckSquare, MessageSquare, Bell, FileText, LayoutDashboard, Users,
  Building2, FolderKanban, Sun, Calendar,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useFeatureFlags } from '../../hooks/useFeatureFlags';
import { searchApi, type SearchResults } from '../../api/search';
import { GAvatar } from '../ui/GAvatar';
import './CommandPalette.css';

// Debounce a value — used so we don't fire a search for every keystroke.
function useDebounced<T>(value: T, delay = 200): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

// Role-based URL builder — the same result may live under different paths
// depending on which role is looking. This keeps every deep-link honest.
function useRoleBase() {
  const { user } = useAuth();
  const role = user?.role ?? 'TEAM';
  return useMemo(() => {
    if (role === 'CEO' || role === 'MD') return '/ceo';
    if (role === 'LEADER') return '/leader';
    return '/team';
  }, [role]);
}

export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounced(query, 200);
  const navigate = useNavigate();
  const { user } = useAuth();
  const roleBase = useRoleBase();
  const { enabled: flagEnabled } = useFeatureFlags();
  const searchEnabled = flagEnabled('feature.globalSearch');

  // Ctrl/Cmd + K to toggle.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', down);
    return () => document.removeEventListener('keydown', down);
  }, [open]);

  /**
   * Lets the Topbar search bar open this palette.
   *
   * A window event rather than lifting `open` into context: the palette is
   * mounted once at the app root and the Topbar is a sibling, so sharing state
   * would mean a provider wrapping both purely to pass one boolean. The portal
   * already uses window CustomEvents for exactly this kind of cross-tree nudge
   * (see chat:message in SocketContext).
   */
  useEffect(() => {
    const openPalette = () => setOpen(true);
    window.addEventListener('palette:open', openPalette);
    return () => window.removeEventListener('palette:open', openPalette);
  }, []);

  // Reset the query every time we close so opening again is clean.
  useEffect(() => { if (!open) setQuery(''); }, [open]);

  const run = useCallback((fn: () => void) => {
    setOpen(false);
    fn();
  }, []);

  const { data: results, isFetching } = useQuery<SearchResults>({
    queryKey: ['search', debouncedQuery],
    queryFn: () => searchApi.query(debouncedQuery),
    // Only run when the palette is open, the query is long enough, AND the
    // admin hasn't turned the search feature off.
    enabled: open && debouncedQuery.trim().length >= 2 && searchEnabled,
    staleTime: 30_000,
  });

  if (!user) return null;

  const showResults = debouncedQuery.trim().length >= 2;
  const empty =
    showResults &&
    !isFetching &&
    (results?.tasks.length ?? 0) === 0 &&
    (results?.projects.length ?? 0) === 0 &&
    (results?.people.length ?? 0) === 0;

  return (
    <Command.Dialog
      open={open}
      onOpenChange={setOpen}
      label="Global search"
      className="cmdk-dialog"
      // Disable cmdk's built-in fuzzy filter — server does the matching and
      // returns already-ranked results.
      shouldFilter={false}
    >
      <div className="cmdk-dialog-header">
        <Search className="cmdk-search-icon" size={16} />
        <Command.Input
          value={query}
          onValueChange={setQuery}
          placeholder="Search tasks, projects, people…"
          autoFocus
        />
        <span className="cmdk-esc">esc</span>
      </div>
      <Command.List>
        {empty && <Command.Empty>No results for "{debouncedQuery}".</Command.Empty>}

        {/* No query → show quick actions */}
        {!showResults && (
          <>
            <Command.Group heading="Jump to">
              <Command.Item onSelect={() => run(() => navigate(`${roleBase}/dashboard`))}>
                <LayoutDashboard size={15} /> Dashboard
              </Command.Item>
              <Command.Item onSelect={() => run(() => navigate(`${roleBase}/tasks`))}>
                <CheckSquare size={15} /> Tasks
              </Command.Item>
              <Command.Item onSelect={() => run(() => navigate(`${roleBase}/chat`))}>
                <MessageSquare size={15} /> Chat
              </Command.Item>
              <Command.Item onSelect={() => run(() => navigate(`${roleBase}/leave`))}>
                <Sun size={15} /> Leave / PTO
              </Command.Item>
              <Command.Item onSelect={() => run(() => navigate(`/meetings`))}>
                <Calendar size={15} /> Meetings
              </Command.Item>
              <Command.Item onSelect={() => run(() => navigate(`/notifications`))}>
                <Bell size={15} /> Notifications
              </Command.Item>
            </Command.Group>

            {(user.role === 'CEO' || user.role === 'MD' || user.role === 'LEADER') && (
              <Command.Group heading="Create">
                <Command.Item onSelect={() => run(() => navigate(`${roleBase}/tasks/new`))}>
                  <FileText size={15} /> New Task
                </Command.Item>
                <Command.Item onSelect={() => run(() => navigate(`${roleBase}/announcements/new`))}>
                  <Bell size={15} /> New Announcement
                </Command.Item>
              </Command.Group>
            )}

            {(user.role === 'CEO' || user.role === 'MD') && (
              <Command.Group heading="Administration">
                <Command.Item onSelect={() => run(() => navigate('/ceo/people'))}>
                  <Users size={15} /> Team
                </Command.Item>
                <Command.Item onSelect={() => run(() => navigate('/ceo/departments'))}>
                  <Building2 size={15} /> Departments
                </Command.Item>
                <Command.Item onSelect={() => run(() => navigate('/ceo/projects'))}>
                  <FolderKanban size={15} /> Projects
                </Command.Item>
                <Command.Item onSelect={() => run(() => navigate('/ceo/activity'))}>
                  <FileText size={15} /> Activity Log
                </Command.Item>
              </Command.Group>
            )}
          </>
        )}

        {/* Query typed → search results */}
        {showResults && isFetching && !results && (
          <div className="cmdk-loading">Searching…</div>
        )}

        {showResults && results && results.tasks.length > 0 && (
          <Command.Group heading="Tasks">
            {results.tasks.map((t) => (
              <Command.Item
                key={t.id}
                value={`task-${t.id}`}
                onSelect={() => run(() => navigate(`${roleBase}/tasks/${t.id}`))}
              >
                <CheckSquare size={15} />
                <span className="cmdk-item-title">{t.title}</span>
                <span className="cmdk-item-hint">
                  {t.status.replace(/_/g, ' ').toLowerCase()}
                  {t.assignee ? ` · ${t.assignee.name}` : ''}
                </span>
              </Command.Item>
            ))}
          </Command.Group>
        )}

        {showResults && results && results.projects.length > 0 && (
          <Command.Group heading="Projects">
            {results.projects.map((p) => (
              <Command.Item
                key={p.id}
                value={`project-${p.id}`}
                onSelect={() => run(() => navigate(`${roleBase}/projects/${p.id}`))}
              >
                <FolderKanban size={15} />
                <span className="cmdk-item-title">{p.title}</span>
                <span className="cmdk-item-hint">
                  {Math.round(p.progress)}% · {p.status.toLowerCase()}
                </span>
              </Command.Item>
            ))}
          </Command.Group>
        )}

        {showResults && results && results.people.length > 0 && (
          <Command.Group heading="People">
            {results.people.map((person) => (
              <Command.Item
                key={person.id}
                value={`person-${person.id}`}
                // Navigate to the appropriate person page based on viewer role.
                onSelect={() =>
                  run(() =>
                    navigate(
                      user.role === 'CEO' || user.role === 'MD'
                        ? `/ceo/people`
                        : user.role === 'LEADER'
                        ? `/leader/team/${person.id}`
                        : `/team/profile`,
                    ),
                  )
                }
              >
                <GAvatar size="xs" name={person.name} src={person.avatarUrl} />
                <span className="cmdk-item-title">{person.name}</span>
                <span className="cmdk-item-hint">
                  {person.role}
                  {person.department ? ` · ${person.department.name}` : ''}
                </span>
              </Command.Item>
            ))}
          </Command.Group>
        )}
      </Command.List>
    </Command.Dialog>
  );
}
