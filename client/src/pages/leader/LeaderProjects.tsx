import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Calendar, FolderOpen, ShieldAlert } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { leaderProjectsApi } from '../../api/leaderProjects';
import { GCard } from '../../components/ui/GCard';
import { GAvatar } from '../../components/ui/GAvatar';
import { GBadge } from '../../components/ui/GBadge';
import { GEmptyState } from '../../components/ui/GEmptyState';
import { ProjectCardSkeleton } from '../../components/ui/Skeleton';

export default function LeaderProjects() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'ACTIVE' | 'ARCHIVED' | 'COMPLETED'>('ACTIVE');

  // Fetch projects
  const { data: projects, isLoading: projectsLoading, error: projectsError } = useQuery({
    queryKey: ['leader', 'projects', activeTab],
    queryFn: () => leaderProjectsApi.getProjects(activeTab),
  });

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="My Projects" />
        <main className="page-area">
          <div className="flex flex-col gap-6">
            
            {/* Header section */}
            <div className="flex items-center justify-between">
              <div>
                <h1 className="page-title">My Projects</h1>
                <p className="page-subtitle">Manage projects where you are the project leader</p>
              </div>
            </div>

            {/* Tabs */}
            <div className="tab-bar">
              <button
                className={`tab-btn ${activeTab === 'ACTIVE' ? 'tab-btn--active' : ''}`}
                onClick={() => setActiveTab('ACTIVE')}
              >
                Active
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

            {/* List grid */}
            {projectsLoading ? (
              <ProjectCardSkeleton count={6} />
            ) : projectsError ? (
              <div className="p-4 bg-red-950/20 text-red-400 border border-red-900/50 rounded-lg text-sm flex items-center gap-2">
                <ShieldAlert size={16} />
                <span>Failed to load projects. Please try again.</span>
              </div>
            ) : !projects || projects.length === 0 ? (
              <GEmptyState
                icon={FolderOpen}
                title={activeTab === 'ACTIVE' ? "No active projects" : activeTab === 'COMPLETED' ? "No completed projects" : "No archived projects"}
                description={activeTab === 'ACTIVE' ? "You are not designated as the leader of any active project." : activeTab === 'COMPLETED' ? "Completed projects where you are the leader will appear here." : "Your archived projects will appear here."}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {projects.map((project) => (
                  <GCard
                    key={project.id}
                    hover={true}
                    onClick={() => navigate(`/leader/projects/${project.id}`)}
                    className="flex flex-col h-[200px] justify-between cursor-pointer"
                  >
                    {/* Top: Title & Badge */}
                    <div className="flex items-start justify-between gap-4">
                      <h3 
                        className="font-semibold text-[15px] text-[var(--text-primary)] line-clamp-1"
                        style={{ fontFamily: 'var(--font-sans)', fontWeight: 600 }}
                      >
                        {project.title}
                      </h3>
                      <GBadge variant={project.status === 'ACTIVE' ? 'success' : project.status === 'COMPLETED' ? 'accent' : 'muted'}>
                        {project.status === 'ACTIVE' ? 'Active' : project.status === 'COMPLETED' ? 'Completed' : 'Archived'}
                      </GBadge>
                    </div>

                    {/* Middle: Progress */}
                    <div className="my-2">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[11px] text-[var(--text-secondary)] font-medium">Progress</span>
                        <span className="font-mono text-[11px] text-[var(--text-tertiary)]">
                          {Math.round(project.progress)}% complete
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-[var(--bg-surface-3)] rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-[var(--accent)] rounded-full transition-all duration-300"
                          style={{ width: `${Math.min(100, Math.max(0, project.progress))}%` }}
                        />
                      </div>
                    </div>

                    {/* Team Members Strip */}
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-[var(--text-secondary)] font-medium">Team:</span>
                      <div className="flex items-center">
                        {project.members.slice(0, 4).map((member, idx) => (
                          <div 
                            key={member.id} 
                            style={{ marginLeft: idx > 0 ? '-8px' : '0px', zIndex: 10 - idx }}
                            title={`${member.user.name} (${member.user.role})`}
                          >
                            <GAvatar 
                              size="xs" 
                              name={member.user.name} 
                              src={member.user.avatarUrl} 
                              className="border border-[var(--bg-surface)]" 
                            />
                          </div>
                        ))}
                        {project.members.length > 4 && (
                          <span className="text-[11px] text-[var(--text-tertiary)] font-medium ml-2">
                            +{project.members.length - 4} more
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Bottom Row */}
                    <div className="flex items-center justify-between border-t border-[var(--border)] pt-2.5 mt-2">
                      {/* Left: Deadline */}
                      <div className="flex items-center gap-1 text-[var(--text-secondary)] font-mono text-[11px]">
                        <Calendar size={12} className="text-[var(--text-tertiary)]" />
                        <span>
                          {project.deadline 
                            ? new Date(project.deadline).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
                            : 'No deadline'
                          }
                        </span>
                      </div>

                      {/* Right: Leader */}
                      <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                        <span className="text-[var(--text-tertiary)] font-medium">Lead:</span>
                        <GAvatar size="xs" name={project.leader.name} src={project.leader.avatarUrl} />
                        <span className="font-medium text-[var(--text-primary)] max-w-[80px] truncate" title={project.leader.name}>
                          {project.leader.name.split(' ')[0]}
                        </span>
                      </div>
                    </div>

                  </GCard>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
