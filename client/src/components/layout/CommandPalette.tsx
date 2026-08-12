import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Command } from 'cmdk';
import {
  Search, CheckSquare, MessageSquare, Bell, FileText, LayoutDashboard, Users,
  Building2, FolderKanban, Sun, Calendar, X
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

// Role-based URL builder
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

  // Lets topbar or mobile FAB trigger open this palette
  useEffect(() => {
    const openPalette = () => setOpen(true);
    window.addEventListener('palette:open', openPalette);
    return () => window.removeEventListener('palette:open', openPalette);
  }, []);

  // Reset the query every time we close so opening again is clean.
  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const run = useCallback((fn: () => void) => {
    setOpen(false);
    fn();
  }, []);

  const { data: results, isFetching } = useQuery<SearchResults>({
    queryKey: ['search', debouncedQuery],
    queryFn: () => searchApi.query(debouncedQuery),
    enabled: open && debouncedQuery.trim().length >= 2 && searchEnabled,
    staleTime: 30_000,
  });

  if (!user || !searchEnabled) return null;

  const showResults = debouncedQuery.trim().length >= 2;
  const empty =
    showResults &&
    !isFetching &&
    (results?.tasks.length ?? 0) === 0 &&
    (results?.projects.length ?? 0) === 0 &&
    (results?.people.length ?? 0) === 0;

  return (
    <>
      {/* Mobile Floating Quick Search Button (FAB) for thumb access */}
      {!open && (
        <button
          type="button"
          className="mobile-search-fab"
          onClick={() => setOpen(true)}
          aria-label="Open mobile search"
          title="Search portal..."
        >
          <Search size={20} />
        </button>
      )}

      {/* Main Command / Search Modal */}
      <Command.Dialog
        open={open}
        onOpenChange={setOpen}
        label="Global search"
        className="cmdk-dialog"
        shouldFilter={false}
      >
        <div className="cmdk-dialog-header">
          <Search className="cmdk-search-icon" size={18} />
          <Command.Input
            value={query}
            onValueChange={setQuery}
            placeholder="Search tasks, projects, people…"
            autoFocus
          />

          {/* Query Clear button (X) when typing */}
          {query.length > 0 && (
            <button
              type="button"
              className="cmdk-clear-btn"
              onClick={() => setQuery('')}
              aria-label="Clear text"
            >
              <X size={14} />
            </button>
          )}

          {/* Desktop Esc shortcut badge */}
          <span className="cmdk-esc">esc</span>

          {/* Mobile Close Button */}
          <button
            type="button"
            className="cmdk-close-btn"
            onClick={() => setOpen(false)}
            aria-label="Close search"
          >
            Cancel
          </button>
        </div>

        <Command.List>
          {empty && <Command.Empty>No results found for "{debouncedQuery}".</Command.Empty>}

          {/* Default quick navigation when no query is entered */}
          {!showResults && (
            <>
              <Command.Group heading="Jump to">
                <Command.Item onSelect={() => run(() => navigate(`${roleBase}/dashboard`))}>
                  <LayoutDashboard size={16} />
                  <span className="cmdk-item-title">Dashboard</span>
                </Command.Item>
                <Command.Item onSelect={() => run(() => navigate(`${roleBase}/tasks`))}>
                  <CheckSquare size={16} />
                  <span className="cmdk-item-title">Tasks</span>
                </Command.Item>
                <Command.Item onSelect={() => run(() => navigate(`${roleBase}/chat`))}>
                  <MessageSquare size={16} />
                  <span className="cmdk-item-title">Chat</span>
                </Command.Item>
                <Command.Item onSelect={() => run(() => navigate(`${roleBase}/leave`))}>
                  <Sun size={16} />
                  <span className="cmdk-item-title">Leave / PTO</span>
                </Command.Item>
                <Command.Item onSelect={() => run(() => navigate(`/meetings`))}>
                  <Calendar size={16} />
                  <span className="cmdk-item-title">Meetings</span>
                </Command.Item>
                <Command.Item onSelect={() => run(() => navigate(`/notifications`))}>
                  <Bell size={16} />
                  <span className="cmdk-item-title">Notifications</span>
                </Command.Item>
              </Command.Group>

              {(user.role === 'CEO' || user.role === 'MD' || user.role === 'LEADER') && (
                <Command.Group heading="Create">
                  <Command.Item onSelect={() => run(() => navigate(`${roleBase}/tasks/new`))}>
                    <FileText size={16} />
                    <span className="cmdk-item-title">New Task</span>
                  </Command.Item>
                  <Command.Item onSelect={() => run(() => navigate(`${roleBase}/announcements/new`))}>
                    <Bell size={16} />
                    <span className="cmdk-item-title">New Announcement</span>
                  </Command.Item>
                </Command.Group>
              )}

              {(user.role === 'CEO' || user.role === 'MD') && (
                <Command.Group heading="Administration">
                  <Command.Item onSelect={() => run(() => navigate('/ceo/people'))}>
                    <Users size={16} />
                    <span className="cmdk-item-title">Team</span>
                  </Command.Item>
                  <Command.Item onSelect={() => run(() => navigate('/ceo/departments'))}>
                    <Building2 size={16} />
                    <span className="cmdk-item-title">Departments</span>
                  </Command.Item>
                  <Command.Item onSelect={() => run(() => navigate('/ceo/projects'))}>
                    <FolderKanban size={16} />
                    <span className="cmdk-item-title">Projects</span>
                  </Command.Item>
                </Command.Group>
              )}
            </>
          )}

          {/* Active query search results */}
          {showResults && isFetching && !results && (
            <div className="cmdk-loading">Searching portal…</div>
          )}

          {showResults && results && results.tasks.length > 0 && (
            <Command.Group heading="Tasks">
              {results.tasks.map((t) => (
                <Command.Item
                  key={t.id}
                  value={`task-${t.id}`}
                  onSelect={() => run(() => navigate(`${roleBase}/tasks/${t.id}`))}
                >
                  <CheckSquare size={16} />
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
                  <FolderKanban size={16} />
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
    </>
  );
}
