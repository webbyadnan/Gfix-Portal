import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Plus, Calendar, FolderOpen, Search, Check, X, ShieldAlert } from 'lucide-react';
import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { ceoProjectsApi, type ProjectUser, type Project } from '../../api/ceoProjects';
import { GCard } from '../../components/ui/GCard';
import { GAvatar } from '../../components/ui/GAvatar';
import { GBadge } from '../../components/ui/GBadge';
import { GEmptyState } from '../../components/ui/GEmptyState';
import { GModal } from '../../components/ui/GModal';

import { ProjectCardSkeleton } from '../../components/ui/Skeleton';
import { useToast } from '../../components/ui/Toast';
import { GDatePicker } from '../../components/ui/GDatePicker';

export default function CeoProjects() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<'ACTIVE' | 'ARCHIVED' | 'COMPLETED'>('ACTIVE');
  const [createOpen, setCreateOpen] = useState(false);

  // Form states
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState('');
  const [leader, setLeader] = useState<ProjectUser | null>(null);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [phases, setPhases] = useState<{ id: string, title: string, startDate: string, endDate: string }[]>([]);
  const [leaderSearch, setLeaderSearch] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [validationError, setValidationError] = useState('');

  // Fetch projects
  const { data: projects, isLoading: projectsLoading, error: projectsError } = useQuery({
    queryKey: ['ceo', 'projects', activeTab],
    queryFn: () => ceoProjectsApi.getProjects(activeTab),
  });

  // Fetch users when modal is open
  const { data: allUsers = [] } = useQuery({
    queryKey: ['ceo', 'users', 'all'],
    queryFn: ceoProjectsApi.getAllUsers,
    enabled: createOpen,
  });

  const handleLeaderSelect = (user: ProjectUser) => {
    setLeader(user);
    setLeaderSearch('');
    // Automatically add leader to members list if not already present
    setSelectedMemberIds((prev) => {
      if (prev.includes(user.id)) return prev;
      return [...prev, user.id];
    });
  };

  const handleMemberToggle = (user: ProjectUser) => {
    if (leader && user.id === leader.id) return; // Leader cannot be toggled off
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

    // Phase validation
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

    const finalMemberIds = Array.from(new Set([
      leader.id,
      ...selectedMemberIds
    ]));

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
        phases: phases.length > 0 ? phases.map(p => ({
          title: p.title.trim(),
          startDate: p.startDate || null,
          endDate: p.endDate || null
        })) : undefined
      });

      toast.success('Project created successfully!');
      qc.invalidateQueries({ queryKey: ['ceo', 'projects'] });
      
      // Reset form and close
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

  // Filters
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
    setPhases(phases.filter(p => p.id !== id));
  };

  const handlePhaseChange = (id: string, field: 'title' | 'startDate' | 'endDate', value: string) => {
    setPhases(phases.map(p => p.id === id ? { ...p, [field]: value } : p));
  };

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Projects" />
        <main className="page-area">
          <div className="flex flex-col gap-6">
            
            {/* Header section */}
            <div className="flex items-center justify-between">
              <div>
                <h1 className="page-title">Projects</h1>
                <p className="page-subtitle">Manage organisation-wide project portfolios</p>
              </div>
              <button onClick={() => setCreateOpen(true)} className="btn btn--primary">
                <Plus size={16} /> New Project
              </button>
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
                description={activeTab === 'ACTIVE' ? "Create a new project to get started." : activeTab === 'COMPLETED' ? "Completed projects will appear here." : "Archived projects will appear here."}
                action={
                  activeTab === 'ACTIVE' && (
                    <button onClick={() => setCreateOpen(true)} className="btn btn--primary mt-2">
                      <Plus size={16} /> New Project
                    </button>
                  )
                }
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {projects.map((project) => (
                  <GCard
                    key={project.id}
                    hover={true}
                    onClick={() => navigate(`/ceo/projects/${project.id}`)}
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

      {/* Creation Modal */}
      <GModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Project"
        maxWidth={500}
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          
          {/* Title */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
              Project Title <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Website Redesign"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="input bg-[var(--bg-base)]"
            />
          </div>

          {/* Description */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
              Description
            </label>
            <textarea
              placeholder="Describe goals, milestones, and details..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="input bg-[var(--bg-base)] min-h-[70px] py-2 resize-none"
            />
          </div>

          {/* Project Phases */}
          <div className="flex flex-col gap-2 border border-[var(--border)] rounded-lg p-3 bg-[var(--bg-surface-2)]">
            <div className="flex items-center justify-between">
              <div className="flex flex-col">
                <label className="text-xs font-semibold text-[var(--text-primary)] uppercase tracking-wider">
                  Project Phases (Optional)
                </label>
                <span className="text-[10px] text-[var(--text-secondary)]">Organize project timeline</span>
              </div>
              <button 
                type="button" 
                onClick={handleAddPhase}
                className="btn btn--ghost text-xs px-2 h-7"
              >
                <Plus size={14} /> Add Phase
              </button>
            </div>
            
            {phases.length > 0 && (
              <div className="flex flex-col gap-3 mt-2">
                {phases.map((phase, idx) => (
                  <div key={phase.id} className="flex flex-col gap-2 p-2.5 bg-[var(--bg-base)] border border-[var(--border)] rounded shadow-sm relative">
                    <button 
                      type="button"
                      onClick={() => handleRemovePhase(phase.id)}
                      className="absolute top-2 right-2 text-[var(--text-tertiary)] hover:text-red-400"
                    >
                      <X size={14} />
                    </button>
                    <div className="flex flex-col gap-1 pr-6">
                      <input 
                        type="text" 
                        placeholder={`Phase ${idx + 1} Title`} 
                        required
                        value={phase.title}
                        onChange={(e) => handlePhaseChange(phase.id, 'title', e.target.value)}
                        className="input h-8 text-sm bg-[var(--bg-surface-3)]"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1">
                        <GDatePicker 
                          label="Start Date" 
                          value={phase.startDate} 
                          onChange={(val) => handlePhaseChange(phase.id, 'startDate', val)}
                        />
                      </div>
                      <div className="flex-1">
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

          {/* Deadline */}
          <div className="flex flex-col gap-1">
            <GDatePicker
              label="Deadline"
              value={deadline}
              onChange={setDeadline}
            />
          </div>

          {/* Project Leader */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
              Project Leader <span className="text-red-400">*</span>
            </label>
            
            {leader ? (
              <div className="flex items-center justify-between p-2 bg-[var(--bg-surface-2)] border border-[var(--border)] rounded-lg">
                <div className="flex items-center gap-2">
                  <GAvatar size="xs" name={leader.name} src={leader.avatarUrl} />
                  <span className="text-xs font-medium text-[var(--text-primary)]">{leader.name}</span>
                  {leader.department && (
                    <span 
                      className="text-[9px] px-1.5 py-0.5 rounded font-semibold"
                      style={{ 
                        backgroundColor: `${leader.department.color}20`, 
                        color: leader.department.color,
                        border: `1px solid ${leader.department.color}40`
                      }}
                    >
                      {leader.department.name}
                    </span>
                  )}
                </div>
                <button 
                  type="button" 
                  onClick={() => { setLeader(null); setLeaderSearch(''); }}
                  className="text-[var(--text-tertiary)] hover:text-red-400 transition-colors p-1"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-[var(--text-tertiary)]">
                  <Search size={14} />
                </div>
                <input
                  type="text"
                  placeholder="Search and select project leader..."
                  value={leaderSearch}
                  onChange={(e) => setLeaderSearch(e.target.value)}
                  className="input bg-[var(--bg-base)] pl-8"
                />
                
                {leaderSearch.trim() && (
                  <div className="mt-1 max-h-40 overflow-y-auto border border-[var(--border)] rounded-lg bg-[var(--bg-surface-2)] divide-y divide-[var(--border)]">
                    {filteredLeaderUsers.length === 0 ? (
                      <div className="p-3 text-xs text-[var(--text-tertiary)] text-center">No active users found</div>
                    ) : (
                      filteredLeaderUsers.map((user) => (
                        <div
                          key={user.id}
                          onClick={() => handleLeaderSelect(user)}
                          className="flex items-center gap-2 p-2 hover:bg-[var(--bg-surface-3)]/50 cursor-pointer transition-colors"
                        >
                          <GAvatar size="xs" name={user.name} src={user.avatarUrl} />
                          <div className="flex flex-col">
                            <span className="text-xs font-medium text-[var(--text-primary)]">{user.name}</span>
                            <span className="text-[10px] text-[var(--text-secondary)]">{user.role}</span>
                          </div>
                          {user.department && (
                            <span 
                              className="text-[9px] px-1.5 py-0.5 rounded font-semibold ml-auto"
                              style={{ 
                                backgroundColor: `${user.department.color}20`, 
                                color: user.department.color,
                                border: `1px solid ${user.department.color}40`
                              }}
                            >
                              {user.department.name}
                            </span>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Project Members */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
              Project Members <span className="text-red-400">*</span>
            </label>
            
            <div className="relative flex flex-col gap-2">
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-[var(--text-tertiary)]">
                  <Search size={14} />
                </div>
                <input
                  type="text"
                  placeholder="Search members to add..."
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  className="input bg-[var(--bg-base)] pl-8"
                />
              </div>

              {/* Members Selection List */}
              <div className="max-h-40 overflow-y-auto border border-[var(--border)] rounded-lg bg-[var(--bg-surface-2)] divide-y divide-[var(--border)]">
                {filteredMemberUsers.length === 0 ? (
                  <div className="p-3 text-xs text-[var(--text-tertiary)] text-center">No active users found</div>
                ) : (
                  filteredMemberUsers.map((user) => {
                    const isLeader = leader?.id === user.id;
                    const isChecked = isLeader || selectedMemberIds.includes(user.id);
                    
                    return (
                      <div
                        key={user.id}
                        onClick={() => handleMemberToggle(user)}
                        className={`flex items-center justify-between p-2 cursor-pointer transition-colors ${
                          isLeader ? 'opacity-70 bg-[var(--bg-surface-3)]/20 cursor-not-allowed' : 'hover:bg-[var(--bg-surface-3)]/50'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <div 
                            className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                              isChecked 
                                ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--bg-base)]' 
                                : 'border-[var(--border-bright)] bg-transparent'
                            }`}
                          >
                            {isChecked && <Check size={11} strokeWidth={3} />}
                          </div>
                          <GAvatar size="xs" name={user.name} src={user.avatarUrl} />
                          <span className="text-xs text-[var(--text-primary)]">{user.name}</span>
                          {user.department && (
                            <span 
                              className="text-[9px] px-1.5 py-0.5 rounded font-semibold"
                              style={{ 
                                backgroundColor: `${user.department.color}20`, 
                                color: user.department.color,
                                border: `1px solid ${user.department.color}40`
                              }}
                            >
                              {user.department.name}
                            </span>
                          )}
                        </div>
                        {isLeader && (
                          <span className="text-[9px] text-[var(--accent)] font-semibold uppercase tracking-wider mr-1">
                            Leader
                          </span>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Total Members Count */}
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] px-1 mt-1">
                <span>Selected: {Array.from(new Set([
                  ...(leader ? [leader.id] : []),
                  ...selectedMemberIds
                ])).length} members total</span>
                <span>Minimum 2 required</span>
              </div>
            </div>
          </div>

          {/* Validation Error */}
          {validationError && (
            <div className="p-2.5 bg-red-950/20 text-red-400 border border-red-900/50 rounded-lg text-xs flex items-center gap-1.5">
              <ShieldAlert size={14} className="shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          {/* Modal Footer */}
          <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-3 mt-1">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="btn btn--ghost h-9 px-4"
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn--primary h-9 px-4"
              disabled={submitting}
            >
              {submitting ? 'Creating…' : 'Create Project'}
            </button>
          </div>

        </form>
      </GModal>
    </div>
  );
}
