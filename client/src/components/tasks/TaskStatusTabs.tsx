import { motion } from 'framer-motion';
import { STATUS_TABS, type StatusFilter } from '../../lib/taskStatusFilter';
import '../../pages/tasks.css';

/**
 * Status filter pills for task lists — the same `.tasks-tab-track` track
 * TaskList.tsx renders, in a shared component so the two can't drift apart.
 *
 * Tab definitions and filtering live in lib/taskStatusFilter.
 */
interface TaskStatusTabsProps {
  activeTab: StatusFilter;
  onChange: (tab: StatusFilter) => void;
  counts: Partial<Record<StatusFilter, number>>;
}

export function TaskStatusTabs({ activeTab, onChange, counts }: TaskStatusTabsProps) {
  return (
    <div className="tasks-tab-track min-w-0 flex-1">
      {STATUS_TABS.map((tab) => {
        const isActive = activeTab === tab.value;
        const count = counts[tab.value] ?? 0;
        return (
          <button
            key={tab.value}
            type="button"
            onClick={() => onChange(tab.value)}
            className={`tasks-tab relative px-[18px] py-2 text-[13px] font-bold rounded-full transition-colors overflow-hidden ${isActive ? 'is-active' : ''}`}
            style={{ color: isActive ? 'var(--accent)' : 'var(--text-secondary)' }}
          >
            {isActive && (
              <motion.div
                layoutId="project-task-active-tab"
                className="absolute inset-0 rounded-full bg-[color-mix(in_srgb,var(--accent)_15%,transparent)]"
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              />
            )}
            <span className="relative z-10 flex items-center gap-2">
              {tab.label}
              {count > 0 && (
                <span
                  className={`px-1.5 py-0.5 text-[10px] rounded-full ${
                    isActive
                      ? 'bg-[var(--accent)]/20 text-[var(--accent)]'
                      : 'bg-[var(--bg-surface-3)] text-[var(--text-tertiary)]'
                  }`}
                >
                  {count}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
