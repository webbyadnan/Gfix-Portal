import { motion } from 'framer-motion';
import { FolderKanban, Activity, CheckCircle2, AlertTriangle, Users } from 'lucide-react';

export interface ProjectStatsData {
  total: number;
  active: number;
  completed: number;
  archived?: number;
  overdueTasks?: number;
  totalMembers?: number;
}

export function ProjectKpiStats({ stats }: { stats: ProjectStatsData }) {
  const cards = [
    {
      label: 'Total Projects',
      value: stats.total,
      subtext: `${stats.active} active portfolio items`,
      icon: FolderKanban,
      color: 'text-blue-500 bg-blue-500/10 border-blue-500/20',
      accentGlow: 'rgba(59, 130, 246, 0.15)',
    },
    {
      label: 'Active Velocity',
      value: stats.active,
      subtext: 'In active execution',
      icon: Activity,
      color: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/20',
      accentGlow: 'rgba(16, 185, 129, 0.15)',
    },
    {
      label: 'Delivered',
      value: stats.completed,
      subtext: 'Completed & archived',
      icon: CheckCircle2,
      color: 'text-indigo-500 bg-indigo-500/10 border-indigo-500/20',
      accentGlow: 'rgba(99, 102, 241, 0.15)',
    },
    {
      label: stats.overdueTasks !== undefined ? 'Risk / Overdue' : 'Total Members',
      value: stats.overdueTasks !== undefined ? stats.overdueTasks : (stats.totalMembers || 0),
      subtext: stats.overdueTasks !== undefined ? (stats.overdueTasks > 0 ? 'Requires attention' : 'All tasks on schedule') : 'Assigned contributors',
      icon: stats.overdueTasks !== undefined ? AlertTriangle : Users,
      color: stats.overdueTasks !== undefined && stats.overdueTasks > 0 
        ? 'text-amber-500 bg-amber-500/10 border-amber-500/20'
        : 'text-sky-500 bg-sky-500/10 border-sky-500/20',
      accentGlow: stats.overdueTasks !== undefined && stats.overdueTasks > 0
        ? 'rgba(245, 158, 11, 0.15)'
        : 'rgba(14, 165, 233, 0.15)',
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 mb-4 sm:mb-6">
      {cards.map((card, i) => {
        const Icon = card.icon;
        return (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: i * 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="group relative p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-[var(--bg-surface)] border border-[var(--border)] shadow-[var(--shadow-xs)] hover:shadow-[var(--shadow-md)] transition-all duration-300 overflow-hidden"
          >
            {/* Subtle top ambient glow */}
            <div 
              className="absolute -top-12 -right-12 w-28 h-28 rounded-full blur-2xl pointer-events-none opacity-40 group-hover:opacity-70 transition-opacity duration-500"
              style={{ background: card.accentGlow }}
            />
            
            <div className="flex items-center justify-between mb-2 sm:mb-3">
              <span className="text-[11px] sm:text-[12px] font-medium text-[var(--text-secondary)] tracking-wide truncate">
                {card.label}
              </span>
              <div className={`p-1.5 sm:p-2 rounded-lg sm:rounded-xl border ${card.color} transition-transform duration-300 group-hover:scale-105 shrink-0`}>
                <Icon size={14} className="sm:w-4 sm:h-4" />
              </div>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)] font-sans">
                {card.value}
              </span>
            </div>

            <p className="mt-0.5 sm:mt-1 text-[10px] sm:text-[11px] text-[var(--text-tertiary)] truncate">
              {card.subtext}
            </p>
          </motion.div>
        );
      })}
    </div>
  );
}
