import { Check } from 'lucide-react';
import { motion } from 'framer-motion';

export interface WizardStep {
  id: number;
  title: string;
  subtitle: string;
}

const STEPS: WizardStep[] = [
  { id: 1, title: 'Basics & Scope', subtitle: 'Title, priority & category' },
  { id: 2, title: 'Instructions & Files', subtitle: 'Description & attachments' },
  { id: 3, title: 'Assignee & Schedule', subtitle: 'Member & target deadline' },
  { id: 4, title: 'Review & Confirm', subtitle: 'Final verification' },
];

interface TaskWizardStepperProps {
  currentStep: number;
  onStepClick?: (stepId: number) => void;
  maxAccessibleStep?: number;
}

export function TaskWizardStepper({
  currentStep,
  onStepClick,
  maxAccessibleStep = 4,
}: TaskWizardStepperProps) {
  return (
    <div className="w-full mb-8">
      {/* Step Indicators Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        {STEPS.map((step) => {
          const isCompleted = step.id < currentStep;
          const isActive = step.id === currentStep;
          const isClickable = onStepClick && step.id <= maxAccessibleStep;

          return (
            <button
              key={step.id}
              type="button"
              disabled={!isClickable}
              onClick={() => isClickable && onStepClick(step.id)}
              className={`relative flex items-center gap-3 p-3.5 rounded-2xl border text-left transition-all duration-300 ${
                isActive
                  ? 'bg-[var(--bg-surface)] border-[var(--accent)] shadow-[0_0_16px_rgba(37,99,235,0.15)] ring-1 ring-[var(--accent)]'
                  : isCompleted
                  ? 'bg-emerald-500/5 border-emerald-500/20 hover:bg-emerald-500/10'
                  : 'bg-[var(--bg-surface-2)]/60 border-[var(--border-subtle)] opacity-70'
              } ${isClickable ? 'cursor-pointer' : 'cursor-default'}`}
            >
              {/* Step Circle */}
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 transition-all duration-300 ${
                  isCompleted
                    ? 'bg-emerald-500 text-white shadow-sm'
                    : isActive
                    ? 'bg-[var(--accent)] text-white shadow-[0_0_10px_rgba(37,99,235,0.4)]'
                    : 'bg-[var(--bg-surface-3)] text-[var(--text-secondary)] border border-[var(--border-bright)]'
                }`}
              >
                {isCompleted ? <Check size={14} strokeWidth={3} /> : step.id}
              </div>

              {/* Step Text */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold tracking-wider uppercase text-[var(--text-tertiary)]">
                    STEP {step.id}
                  </span>
                </div>
                <div
                  className={`text-xs font-semibold truncate ${
                    isActive
                      ? 'text-[var(--text-primary)] font-bold'
                      : isCompleted
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  {step.title}
                </div>
              </div>

              {/* Active Step Indicator Glow Line */}
              {isActive && (
                <motion.div
                  layoutId="activeWizardStepTab"
                  className="absolute -bottom-[1px] left-4 right-4 h-0.5 bg-[var(--accent)] rounded-full"
                  transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
