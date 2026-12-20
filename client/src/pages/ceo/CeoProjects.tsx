import { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, FolderOpen, Search, Check, X, ShieldAlert, Layers, LayoutList, LayoutGrid } from 'lucide-react';
import { ceoProjectsApi, type ProjectUser, type Project } from '../../api/ceoProjects';
import { GAvatar } from '../../components/ui/GAvatar';
import { GEmptyState } from '../../components/ui/GEmptyState';
import { GModal } from '../../components/ui/GModal';

import { ProjectCardSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { GDatePicker } from '../../components/ui/GDatePicker';
import PageShell from '../../components/layout/PageShell';
import { ProjectKpiStats } from '../../components/projects/ProjectKpiStats';
import { ProjectCard } from '../../components/projects/ProjectCard';
import { ProjectList } from '../../components/projects/ProjectList';
import { isProjectOverdue } from '../../lib/overdue';
import { readPersistedViewMode, persistViewMode } from '../../hooks/usePersistedViewMode';
import { motion, AnimatePresence } from 'framer-motion';

type ProjectsTab = 'ACTIVE' | 'COMPLETED' | 'ARCHIVED' | 'OVERDUE';
type ProjectsView = 'grid' | 'list';

export default function CeoProjects() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();

  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<ProjectsTab>('ACTIVE');
  const [searchQuery, setSearchQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  // View lives in the URL so it survives refresh, back-button and sharing —
  // same pattern the task page uses for ?view=list|kanban.
  // View lives in the URL so it survives refresh, back-button and sharing —
  // same pattern the task page uses for ?view=list|kanban. A fresh navigation
  // (no ?view= in the URL) falls back to the last chosen view rather than
  // silently resetting to grid.
  const urlView = searchParams.get('view');
  const view: ProjectsView =
    urlView === 'list' || urlView === 'grid'
      ? urlView
      : readPersistedViewMode<ProjectsView>('gfix-projects-view', ['grid', 'list'], 'grid');

  const handleViewChange = (next: ProjectsView) => {
    persistViewMode('gfix-projects-view', next);
    setSearchParams((prev) => {
      prev.set('view', next);
      return prev;
    });
  };

  // Form states
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState('');
  const [leader, setLeader] = useState<ProjectUser | null>(null);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [phases, setPhases] = useState<{ id: string; title: string; startDate: string; endDate: string }[]>([]);
  const [leaderSearch, setLeaderSearch] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [validationError, setValidationError] = useState('');

  // An overdue project is by definition still ACTIVE, so the OVERDUE tab fetches
  // the active set and narrows it client-side below.
  const apiStatus = activeTab === 'OVERDUE' ? 'ACTIVE' : activeTab;

  // Fetch projects
  const { data: projects = [], isLoading: projectsLoading, error: projectsError } = useQuery({
    queryKey: ['ceo', 'projects', apiStatus],
    queryFn: () => ceoProjectsApi.getProjects(apiStatus),
  });

  // Fetch users when modal is open
  const { data: allUsers = [] } = useQuery({
    queryKey: ['ceo', 'users', 'all'],
    queryFn: ceoProjectsApi.getAllUsers,
    enabled: createOpen,
  });

  // Calculate top KPI stats
  const kpiStats = useMemo(() => {
    const total = projects.length;
    const active = projects.filter((p) => p.status === 'ACTIVE').length;
    const completed = projects.filter((p) => p.status === 'COMPLETED').length;
    const archived = projects.filter((p) => p.status === 'ARCHIVED').length;
    const overdueTasks = projects.filter(isProjectOverdue).length;

    return { total, active, completed, archived, overdueTasks };
  }, [projects]);

  // Tab scope first, then search within it
  const tabProjects = useMemo(() => {
    if (activeTab === 'OVERDUE') return projects.filter(isProjectOverdue);
    return projects;
  }, [projects, activeTab]);

  // Filtered projects by search query
  const filteredProjects = useMemo(() => {
    if (!searchQuery.trim()) return tabProjects;
    const q = searchQuery.toLowerCase();
    return tabProjects.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.description && p.description.toLowerCase().includes(q)) ||
        (p.leader && p.leader.name.toLowerCase().includes(q))
    );
  }, [tabProjects, searchQuery]);

  const handleLeaderSelect = (user: ProjectUser) => {
    setLeader(user);
    setLeaderSearch('');
    setSelectedMemberIds((prev) => {
      if (prev.includes(user.id)) return prev;
      return [...prev, user.id];
    });
  };

  const handleMemberToggle = (user: ProjectUser) => {
    if (leader && user.id === leader.id) return;
    setSelectedMemberIds((prev) => {
      if (prev.includes(user.id)) {
        return prev.filter((id) => id !== user.id);
      } else {
        return [...prev, user.id];
      }
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');

    for (const phase of phases) {
      if (!phase.title.trim()) {
        setValidationError('All phases must have a title.');
        return;
      }
    }

    if (!title.trim()) {
      setValidationError('Project title is required.');
      return;
    }

    if (!leader) {
      setValidationError('Project leader is required.');
      return;
    }

    const finalMemberIds = Array.from(new Set([leader.id, ...selectedMemberIds]));

    if (finalMemberIds.length < 2) {
      setValidationError('At least 2 members total (including the leader) are required.');
      return;
    }

    try {
      setSubmitting(true);
      await ceoProjectsApi.createProject({
        title: title.trim(),
        description: description.trim() || undefined,
        deadline: deadline || null,
        leaderId: leader.id,
        memberIds: finalMemberIds,
        phases:
          phases.length > 0
            ? phases.map((p) => ({
                title: p.title.trim(),
                startDate: p.startDate || null,
                endDate: p.endDate || null,
              }))
            : undefined,
      });

      toast.success('Project created successfully!');
      qc.invalidateQueries({ queryKey: ['ceo', 'projects'] });

      // Reset form
      setTitle('');
      setDescription('');
      setDeadline('');
      setLeader(null);
      setSelectedMemberIds([]);
      setLeaderSearch('');
      setMemberSearch('');
      setPhases([]);
      setCreateOpen(false);
    } catch (err: any) {
      console.error(err);
      const msg = err.response?.data?.message || 'Failed to create project.';
      setValidationError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredLeaderUsers = allUsers.filter((u) =>
    (u.name ?? '').toLowerCase().includes(leaderSearch.toLowerCase())
  );

  const filteredMemberUsers = allUsers.filter((u) =>
    (u.name ?? '').toLowerCase().includes(memberSearch.toLowerCase())
  );

  const handleAddPhase = () => {
    setPhases([...phases, { id: Date.now().toString(), title: '', startDate: '', endDate: '' }]);
  };

  const handleRemovePhase = (id: string) => {
    setPhases(phases.filter((p) => p.id !== id));
  };

  const handlePhaseChange = (id: string, field: 'title' | 'startDate' | 'endDate', value: string) => {
    setPhases(phases.map((p) => (p.id === id ? { ...p, [field]: value } : p)));
  };

  return (
    <>
      <PageShell title="Projects">
        <div className="flex flex-col gap-6">
          {/* Top Bar Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="page-title">Projects</h1>
              <p className="page-subtitle">Manage organization-wide project portfolios</p>
            </div>
            <button
              onClick={() => setCreateOpen(true)}
              className="btn btn--primary self-start sm:self-auto shadow-md hover:shadow-lg transition-all"
            >
              <Plus size={16} /> New Project
            </button>
          </div>

          {/* Top KPI Metrics Banner */}
          <ProjectKpiStats stats={kpiStats} />

          {/* Search Bar & Tabs Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-2 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-[var(--shadow-xs)]">
            {/* Filter Tabs */}
            <div className="tab-bar border-0 bg-transparent p-0 w-full md:w-auto min-w-0">
              <button
                className={`tab-btn ${activeTab === 'ACTIVE' ? 'tab-btn--active' : ''}`}
                onClick={() => setActiveTab('ACTIVE')}
              >
                Active Projects
              </button>
              <button
                className={`tab-btn ${activeTab === 'COMPLETED' ? 'tab-btn--active' : ''}`}
                onClick={() => setActiveTab('COMPLETED')}
              >
                Completed
              </button>
              <button
                className={`tab-btn ${activeTab === 'ARCHIVED' ? 'tab-btn--active' : ''}`}
                onClick={() => setActiveTab('ARCHIVED')}
              >
                Archived
              </button>
              <button
                className={`tab-btn ${activeTab === 'OVERDUE' ? 'tab-btn--active' : ''}`}
                onClick={() => setActiveTab('OVERDUE')}
              >
                Overdue{kpiStats.overdueTasks > 0 && ` (${kpiStats.overdueTasks})`}
              </button>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 w-full md:w-auto min-w-0">
              {/* Search Input */}
              <div className="relative flex-1 min-w-0 sm:min-w-[240px]">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]"
                />
                <div className="fw"><input
                  type="text"
                  placeholder="Search projects or leads..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="input search-input"
                /></div>
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              {/* View Toggle */}
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-surface-2)] border border-[var(--border)] shrink-0">
                <button
                  onClick={() => handleViewChange('grid')}
                  className={`p-1.5 rounded-md transition-all ${
                    view === 'grid'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-tertiary)] hover:text-[var(--text-primary)]'
                  }`}
                  title="Card View"
                >
                  <LayoutGrid size={16} />
                </button>
                <button
                  onClick={() => handleViewChange('list')}
                  className={`p-1.5 rounded-md transition-all ${
                    view === 'list'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-tertiary)] hover:text-[var(--text-primary)]'
                  }`}
                  title="List View"
                >
                  <LayoutList size={16} />
                </button>
              </div>
            </div>
          </div>

          {/* Projects Card Grid */}
          {projectsLoading ? (
            <ProjectCardSkeleton count={6} />
          ) : projectsError ? (
            <div className="p-4 bg-red-950/20 text-red-400 border border-red-900/50 rounded-xl text-sm flex items-center gap-2">
              <ShieldAlert size={16} />
              <span>Failed to load projects. Please try again.</span>
            </div>
          ) : filteredProjects.length === 0 ? (
            <GEmptyState
              icon={FolderOpen}
              title={
                searchQuery
                  ? 'No matching projects found'
                  : activeTab === 'OVERDUE'
                  ? 'No overdue projects'
                  : activeTab === 'ACTIVE'
                  ? 'No active projects'
                  : activeTab === 'COMPLETED'
                  ? 'No completed projects'
                  : 'No archived projects'
              }
              description={
                searchQuery
                  ? `No project matched "${searchQuery}".`
                  : activeTab === 'OVERDUE'
                  ? 'Nothing is past its deadline. All active projects are on schedule.'
                  : activeTab === 'ACTIVE'
                  ? 'Create a new project to get started.'
                  : activeTab === 'COMPLETED'
                  ? 'Completed projects will appear here.'
                  : 'Archived projects will appear here.'
              }
              action={
                activeTab === 'ACTIVE' &&
                !searchQuery && (
                  <button onClick={() => setCreateOpen(true)} className="btn btn--primary mt-2">
                    <Plus size={16} /> New Project
                  </button>
                )
              }
            />
          ) : view === 'list' ? (
            <ProjectList
              projects={filteredProjects.map((project) => ({
                id: project.id,
                title: project.title,
                description: project.description,
                status: project.status,
                progress: project.progress,
                deadline: project.deadline,
                leader: project.leader,
                members: project.members.map((m) => m.user),
                phases: project.phases,
              }))}
              basePath="/ceo/projects"
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredProjects.map((project, idx) => (
                <ProjectCard
                  key={project.id}
                  project={{
                    id: project.id,
                    title: project.title,
                    description: project.description,
                    status: project.status,
                    progress: project.progress,
                    deadline: project.deadline,
                    leader: project.leader,
                    members: project.members.map((m) => m.user),
                    phases: project.phases,
                  }}
                  onClick={() => navigate(`/ceo/projects/${project.id}`)}
                  index={idx}
                />
              ))}
            </div>
          )}
        </div>
      </PageShell>

      {/* Creation Modal */}
      <GModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Project"
        maxWidth={540}
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {/* Title */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
              Project Title <span className="text-red-400">*</span>
            </label>
            <div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}><input
              type="text"
              required
              placeholder="e.g. Core System Architecture"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="input bg-[var(--bg-base)]"
            /></div>
          </div>

          {/* Description */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
              Description
            </label>
            <div className="fw">
              <textarea
                placeholder="Describe goals, scope, and objectives..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                className="input bg-[var(--bg-base)] min-h-[70px] py-2 resize-none"
              />
            </div>
          </div>

          {/* Project Phases */}
          <div className="flex flex-col gap-2 border border-[var(--border)] rounded-xl p-3.5 bg-[var(--bg-surface-2)]">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex flex-col">
                <label className="text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wider flex items-center gap-1.5">
                  <Layers size={13} className="text-blue-500" />
                  Project Phases (Optional)
                </label>
                <span className="text-[10px] text-[var(--text-secondary)]">
                  Organize project timeline into milestone phases
                </span>
              </div>
              <button
                type="button"
                onClick={handleAddPhase}
                className="btn btn--ghost text-xs px-2.5 h-7"
              >
                <Plus size={14} /> Add Phase
              </button>
            </div>

            {phases.length > 0 && (
              <div className="flex flex-col gap-3 mt-2">
                {phases.map((phase, idx) => (
                  <div
                    key={phase.id}
                    className="flex flex-col gap-2 p-3 bg-[var(--bg-base)] border border-[var(--border)] rounded-lg relative"
                  >
                    <button
                      type="button"
                      onClick={() => handleRemovePhase(phase.id)}
                      className="absolute top-2.5 right-2.5 text-[var(--text-tertiary)] hover:text-red-400 transition-colors"
                    >
                      <X size={14} />
                    </button>
                    <div className="flex flex-col gap-1 pr-6">
                      <div className="fw" style={{ '--dl': '-4s' } as React.CSSProperties}><input
                        type="text"
                        placeholder={`Phase ${idx + 1} Title`}
                        required
                        value={phase.title}
                        onChange={(e) => handlePhaseChange(phase.id, 'title', e.target.value)}
                        className="input h-8 text-xs bg-[var(--bg-surface-3)]"
                      /></div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="min-w-0">
                        <GDatePicker
                          label="Start Date"
                          value={phase.startDate}
                          onChange={(val) => handlePhaseChange(phase.id, 'startDate', val)}
                        />
                      </div>
                      <div className="min-w-0">
                        <GDatePicker
                          label="End Date"
                          value={phase.endDate}
                          onChange={(val) => handlePhaseChange(phase.id, 'endDate', val)}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Target Deadline */}
          <div className="flex flex-col gap-1">
            <GDatePicker
              label="Overall Project Deadline"
              value={deadline}
              onChange={(val) => setDeadline(val)}
            />
          </div>

          {/* Project Leader Selection */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
              Project Leader <span className="text-red-400">*</span>
            </label>
            {leader ? (
              <div className="flex items-center justify-between p-2.5 rounded-lg border border-blue-500/30 bg-blue-500/10">
                <div className="flex items-center gap-2">
                  <GAvatar size="xs" name={leader.name} src={leader.avatarUrl} />
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {leader.name}
                    </div>
                    <div className="text-[10px] text-[var(--text-secondary)]">
                      {leader.role}
                    </div>

                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setLeader(null)}
                  className="text-[var(--text-tertiary)] hover:text-red-400 p-1"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="relative">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]"
                  />
                  <div className="fw" style={{ '--dl': '-6s' } as React.CSSProperties}><input
                    type="text"
                    placeholder="Search for leader..."
                    value={leaderSearch}
                    onChange={(e) => setLeaderSearch(e.target.value)}
                    className="input search-input search-input--sm"
                  /></div>
                </div>
                <div className="max-h-36 overflow-y-auto border border-[var(--border)] rounded-lg divide-y divide-[var(--border-subtle)] bg-[var(--bg-base)]">
                  {filteredLeaderUsers.length === 0 ? (
                    <div className="p-3 text-center text-xs text-[var(--text-tertiary)]">
                      No users found
                    </div>
                  ) : (
                    filteredLeaderUsers.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => handleLeaderSelect(u)}
                        className="w-full p-2 text-left flex items-center justify-between hover:bg-[var(--bg-surface-2)] transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <GAvatar size="xs" name={u.name} src={u.avatarUrl} />
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                              {u.name}
                            </div>
                            <div className="text-[10px] text-[var(--text-tertiary)] truncate">{u.role}</div>
                          </div>
                        </div>
                        <span className="text-[10px] text-[var(--accent)] font-medium">Select</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Project Members Selection */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
              Assign Team Members (At least 1 additional member)
            </label>
            <div className="relative">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]"
              />
              <div className="fw"><input
                type="text"
                placeholder="Search team members..."
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                className="input search-input search-input--sm"
              /></div>
            </div>
            <div className="max-h-40 overflow-y-auto border border-[var(--border)] rounded-lg divide-y divide-[var(--border-subtle)] bg-[var(--bg-base)]">
              {filteredMemberUsers.length === 0 ? (
                <div className="p-3 text-center text-xs text-[var(--text-tertiary)]">
                  No users found
                </div>
              ) : (
                filteredMemberUsers.map((u) => {
                  const isLeader = leader?.id === u.id;
                  const isSelected = selectedMemberIds.includes(u.id);

                  return (
                    <button
                      key={u.id}
                      type="button"
                      disabled={isLeader}
                      onClick={() => handleMemberToggle(u)}
                      className={`w-full p-2 text-left flex items-center justify-between hover:bg-[var(--bg-surface-2)] transition-colors ${
                        isLeader ? 'opacity-60 cursor-not-allowed bg-blue-500/5' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <GAvatar size="xs" name={u.name} src={u.avatarUrl} />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                            {u.name} {isLeader && '(Leader)'}
                          </div>
                          <div className="text-[10px] text-[var(--text-tertiary)] truncate">{u.role}</div>
                        </div>
                      </div>
                      <div
                        className={`w-4 h-4 rounded flex items-center justify-center border ${
                          isSelected
                            ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                            : 'border-[var(--border-bright)]'
                        }`}
                      >
                        {isSelected && <Check size={12} />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Validation error notice */}
          {validationError && (
            <div className="p-2.5 bg-red-500/10 border border-red-500/20 text-red-500 rounded-lg text-xs font-medium flex items-center gap-2">
              <ShieldAlert size={14} />
              <span>{validationError}</span>
            </div>
          )}

          {/* Footer Submit Buttons */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)] mt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="btn btn--ghost text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn btn--primary text-xs shadow-sm"
            >
              {submitting ? 'Creating...' : 'Create Project'}
            </button>
          </div>
        </form>
      </GModal>
    </>
  );
}
