import { useRef, useState } from 'react';
import { Sparkles, Loader2, RefreshCw, Eraser } from 'lucide-react';
import { useToast } from '../ui/Toast';
import { useAuth } from '../../hooks/useAuth';
import { generateTaskDetails, buildTaskFromAI, type AppliedTaskFields } from '../../lib/ai/taskGenerator';
import type { TaskGenLanguage } from '../../api/ai';
import './AITaskGenerator.css';

// Only Leaders, Operations Managers, and executives may use AI generation.
function canUseTaskGen(user: { role?: string; isOM?: boolean } | null | undefined): boolean {
  if (!user) return false;
  return ['CEO', 'MD', 'LEADER'].includes(user.role ?? '') || user.isOM === true;
}

interface AITaskGeneratorProps {
  title: string;
  onTitleChange: (title: string) => void;
  assigneeId?: string;
  /** Current description in the form — used to detect manual edits before regenerating. */
  currentDescription?: string;
  /** Notified while a generation is in flight so the parent can show skeletons. */
  onGeneratingChange?: (generating: boolean) => void;
  /** Called with the mapped form fields once generation succeeds. */
  onApply: (fields: AppliedTaskFields, meta: { language: TaskGenLanguage }) => void;
  /** Reset the AI-filled fields so the user can fill them manually. */
  onClear?: () => void;
  disabled?: boolean;
}

const PLACEHOLDERS: Record<TaskGenLanguage, string> = {
  en: 'e.g. Fix broken login button on mobile',
  ur: 'مثلاً: موبائل پر لاگ اِن بٹن ٹھیک کریں',
};

export function AITaskGenerator({
  title,
  onTitleChange,
  assigneeId,
  currentDescription,
  onGeneratingChange,
  onApply,
  onClear,
  disabled,
}: AITaskGeneratorProps) {
  const [language, setLanguage] = useState<TaskGenLanguage>('en');
  const [busy, setBusy] = useState(false);
  const [hasGenerated, setHasGenerated] = useState(false);
  // The description we last applied — lets us detect manual edits before regenerating.
  const lastGeneratedRef = useRef<string | null>(null);
  const toast = useToast();
  const { user } = useAuth();

  const runGenerate = async () => {
    if (title.trim().length < 3) {
      toast.error('Enter a task title first (at least 3 characters).');
      return;
    }
    setBusy(true);
    onGeneratingChange?.(true);
    try {
      const result = await generateTaskDetails(title, language, assigneeId);
      const fields = buildTaskFromAI(result);
      lastGeneratedRef.current = fields.descriptionHtml;
      onApply(fields, { language });
      setHasGenerated(true);
    } catch {
      toast.error('AI generation failed. Please try again.');
    } finally {
      setBusy(false);
      onGeneratingChange?.(false);
    }
  };

  const handleRegenerate = () => {
    // Warn before discarding manual edits to the description.
    const edited =
      lastGeneratedRef.current !== null &&
      (currentDescription ?? '') !== lastGeneratedRef.current;
    if (edited && !window.confirm('This will replace your edits. Continue?')) return;
    runGenerate();
  };

  const handleClear = () => {
    lastGeneratedRef.current = null;
    setHasGenerated(false);
    onClear?.();
  };

  // Hide entirely for non-allowlisted roles (backend also enforces 403).
  if (!canUseTaskGen(user)) return null;

  return (
    <div className="ai-taskgen">
      <div className="ai-taskgen__head">
        <div className="ai-taskgen__title">
          <Sparkles size={15} /> Generate with AI
        </div>
        {/* Language toggle — affects the AI content language only */}
        <div className="ai-taskgen__lang" role="group" aria-label="Generation language">
          <button
            type="button"
            className={`ai-taskgen__lang-btn${language === 'en' ? ' ai-taskgen__lang-btn--active' : ''}`}
            onClick={() => setLanguage('en')}
            aria-pressed={language === 'en'}
          >
            EN
          </button>
          <button
            type="button"
            className={`ai-taskgen__lang-btn${language === 'ur' ? ' ai-taskgen__lang-btn--active' : ''}`}
            onClick={() => setLanguage('ur')}
            aria-pressed={language === 'ur'}
          >
            اردو
          </button>
        </div>
      </div>

      <label className="task-create-form__label" htmlFor="task-title">Title</label>
      <input
        id="task-title"
        type="text"
        placeholder={PLACEHOLDERS[language]}
        value={title}
        onChange={(e) => onTitleChange(e.target.value)}
        disabled={disabled || busy}
        required
      />

      <div className="ai-taskgen__actions">
        {!hasGenerated ? (
          <button
            type="button"
            className="tasks-btn tasks-btn--primary"
            style={{ width: 'auto', gap: 8 }}
            onClick={runGenerate}
            disabled={disabled || busy}
          >
            {busy ? <Loader2 size={15} className="ai-spin" /> : <Sparkles size={15} />}
            {busy ? 'Generating…' : 'Generate'}
          </button>
        ) : (
          <>
            <button
              type="button"
              className="tasks-btn tasks-btn--primary"
              style={{ width: 'auto', gap: 8 }}
              onClick={handleRegenerate}
              disabled={disabled || busy}
            >
              {busy ? <Loader2 size={15} className="ai-spin" /> : <RefreshCw size={15} />}
              {busy ? 'Generating…' : 'Regenerate'}
            </button>
            <button
              type="button"
              className="tasks-btn tasks-btn--ghost"
              style={{ width: 'auto', gap: 8 }}
              onClick={handleClear}
              disabled={disabled || busy}
            >
              <Eraser size={15} /> Clear & manual
            </button>
          </>
        )}
      </div>
    </div>
  );
}
