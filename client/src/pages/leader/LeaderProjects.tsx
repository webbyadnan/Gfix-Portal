import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FolderOpen, ShieldAlert, Search, X, LayoutList, LayoutGrid } from 'lucide-react';
import { leaderProjectsApi } from '../../api/leaderProjects';
import { GEmptyState } from '../../components/ui/GEmptyState';
import { ProjectCardSkeleton } from '../../components/ui/Skeleton';
import PageShell from '../../components/layout/PageShell';
import { ProjectKpiStats } from '../../components/projects/ProjectKpiStats';
import { ProjectCard } from '../../components/projects/ProjectCard';
import { ProjectList } from '../../components/projects/ProjectList';
import { isProjectOverdue } from '../../lib/overdue';
import { readPersistedViewMode, persistViewMode } from '../../hooks/usePersistedViewMode';

type Tab = 'ACTIVE' | 'COMPLETED' | 'ARCHIVED' | 'OVERDUE';
type View = 'grid' | 'list';

export default function LeaderProjects() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<Tab>('ACTIVE');
  const [searchQuery, setSearchQuery] = useState('');

  // View lives in the URL so it survives refresh, back-button and sharing —
  // same pattern the task page uses for ?view=list|kanban. A fresh navigation
  // (no ?view= in the URL) falls back to the last chosen view rather than
  // silently resetting to grid.
  const urlView = searchParams.get('view');
  const view: View =
    urlView === 'list' || urlView === 'grid'
      ? urlView
      : readPersistedViewMode<View>('gfix-projects-view', ['grid', 'list'], 'grid');

  const handleViewChange = (next: View) => {
    persistViewMode('gfix-projects-view', next);
    setSearchParams((prev) => {
      prev.set('view', next);
      return prev;
    });
  };

  // An overdue project is by definition still ACTIVE, so the OVERDUE tab fetches
  // the active set and narrows it client-side below.
  const apiStatus = activeTab === 'OVERDUE' ? 'ACTIVE' : activeTab;

  const { data: projects = [], isLoading: projectsLoading, error: projectsError } = useQuery({
    queryKey: ['leader', 'projects', apiStatus],
    queryFn: () => leaderProjectsApi.getProjects(apiStatus),
  });

  // Calculate KPI stats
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

  const filteredProjects = useMemo(() => {
    if (!searchQuery.trim()) return tabProjects;
    const q = searchQuery.toLowerCase();
    return tabProjects.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.description && p.description.toLowerCase().includes(q))
    );
  }, [tabProjects, searchQuery]);

  return (
    <PageShell title="My Projects">
      <div className="flex flex-col gap-6">
        {/* Header section */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="page-title">My Projects</h1>
            <p className="page-subtitle">Manage projects where you are designated as the team lead</p>
          </div>
        </div>

        {/* Top KPI Metrics Banner */}
        <ProjectKpiStats stats={kpiStats} />

        {/* Filter Bar & Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-2 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-[var(--shadow-xs)]">
          {/* Tabs */}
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
                placeholder="Search my projects..."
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

        {/* Projects */}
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
                ? 'You are not designated as the leader of any active project.'
                : activeTab === 'COMPLETED'
                ? 'Completed projects where you are the leader will appear here.'
                : 'Your archived projects will appear here.'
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
            basePath="/leader/projects"
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProjects.map((project, idx) => (
              <ProjectCard
                key={project.id}
                roleBadgeText="Leader"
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
                onClick={() => navigate(`/leader/projects/${project.id}`)}
                index={idx}
              />
            ))}
          </div>
        )}
      </div>
    </PageShell>
  );
}
