import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { FolderOpen, ShieldAlert, Search, X } from 'lucide-react';
import { leaderProjectsApi } from '../../api/leaderProjects';
import { GEmptyState } from '../../components/ui/GEmptyState';
import { ProjectCardSkeleton } from '../../components/ui/Skeleton';
import PageShell from '../../components/layout/PageShell';
import { ProjectKpiStats } from '../../components/projects/ProjectKpiStats';
import { ProjectCard } from '../../components/projects/ProjectCard';

export default function LeaderProjects() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'ACTIVE' | 'ARCHIVED' | 'COMPLETED'>('ACTIVE');
  const [searchQuery, setSearchQuery] = useState('');

  // Fetch projects
  const { data: projects = [], isLoading: projectsLoading, error: projectsError } = useQuery({
    queryKey: ['leader', 'projects', activeTab],
    queryFn: () => leaderProjectsApi.getProjects(activeTab),
  });

  // Calculate KPI stats
  const kpiStats = useMemo(() => {
    const total = projects.length;
    const active = projects.filter((p) => p.status === 'ACTIVE').length;
    const completed = projects.filter((p) => p.status === 'COMPLETED').length;
    const archived = projects.filter((p) => p.status === 'ARCHIVED').length;
    const overdueTasks = projects.reduce((acc, p) => {
      const isOverdue = p.deadline && new Date(p.deadline) < new Date() && p.status === 'ACTIVE';
      return acc + (isOverdue ? 1 : 0);
    }, 0);

    return { total, active, completed, archived, overdueTasks };
  }, [projects]);

  // Filtered projects
  const filteredProjects = useMemo(() => {
    if (!searchQuery.trim()) return projects;
    const q = searchQuery.toLowerCase();
    return projects.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.description && p.description.toLowerCase().includes(q))
    );
  }, [projects, searchQuery]);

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
          <div className="tab-bar border-0 bg-transparent p-0">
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
          </div>

          {/* Search Input */}
          <div className="relative min-w-[240px]">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]"
            />
            <input
              type="text"
              placeholder="Search my projects..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input pl-9 h-9 text-xs bg-[var(--bg-surface-2)] border-[var(--border-subtle)] focus:bg-[var(--bg-surface)]"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {/* List grid */}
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
                : activeTab === 'ACTIVE'
                ? 'No active projects'
                : activeTab === 'COMPLETED'
                ? 'No completed projects'
                : 'No archived projects'
            }
            description={
              searchQuery
                ? `No project matched "${searchQuery}".`
                : activeTab === 'ACTIVE'
                ? 'You are not designated as the leader of any active project.'
                : activeTab === 'COMPLETED'
                ? 'Completed projects where you are the leader will appear here.'
                : 'Your archived projects will appear here.'
            }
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
