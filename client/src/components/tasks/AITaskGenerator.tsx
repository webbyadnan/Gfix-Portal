import { useRef, useState } from 'react';
import { Sparkles, Loader2, RefreshCw, Eraser } from 'lucide-react';
import { useToast } from '../ui/Toast';
import { useAuth } from '../../hooks/useAuth';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { generateTaskFromDescription, buildTaskFromAI, type AppliedTaskFields } from '../../lib/ai/taskGenerator';
import type { TaskGenLanguage } from '../../api/ai';
import './AITaskGenerator.css';

// Only Leaders, Operations Managers, and executives may use AI generation.
function canUseTaskGen(user: { role?: string; isOM?: boolean } | null | undefined): boolean {
  if (!user) return false;
  return ['CEO', 'MD', 'LEADER'].includes(user.role ?? '') || user.isOM === true;
}

const MIN_CHARS = 10;
const MAX_CHARS = 1000;

const PLACEHOLDERS: Record<TaskGenLanguage, string> = {
  en: 'e.g. The login button is not working on mobile, users cant sign in since morning and we are losing signups...',
  ur: 'مثال: portal ka chat bohat slow ho gaya hai, messages send hone mein 5 seconds lag rahay hain, users complain kar rahay hain...',
};

// Snapshot of the fields we last applied — used to detect manual edits.
interface Snapshot {
  title: string;
  description: string;
  priority: string;
  dueDate: string;
}

interface AITaskGeneratorProps {
  assigneeId?: string;
  /** Current form values, to detect manual edits before regenerating. */
  current: Snapshot;
  /** Notified while a generation is in flight so the parent can show skeletons. */
  onGeneratingChange?: (generating: boolean) => void;
  /** Called with the mapped form fields (incl. AI title) once generation succeeds. */
  onApply: (fields: AppliedTaskFields, meta: { language: TaskGenLanguage }) => void;
  /** Reset all AI-filled fields so the user can fill them manually. */
  onClear?: () => void;
  disabled?: boolean;
}

export function AITaskGenerator({
  assigneeId,
  current,
  onGeneratingChange,
  onApply,
  onClear,
  disabled,
}: AITaskGeneratorProps) {
  const [language, setLanguage] = useState<TaskGenLanguage>('en');
  const [problemText, setProblemText] = useState('');
  const [busy, setBusy] = useState(false);
  const [hasGenerated, setHasGenerated] = useState(false);
  const [showRegenerateConfirm, setShowRegenerateConfirm] = useState(false);
  const snapshotRef = useRef<Snapshot | null>(null);
  const toast = useToast();
  const { user } = useAuth();

  const runGenerate = async () => {
    const text = problemText.trim();
    if (text.length < MIN_CHARS) {
      toast.error(`Describe the task in at least ${MIN_CHARS} characters.`);
      return;
    }
    setBusy(true);
    onGeneratingChange?.(true);
    try {
      const result = await generateTaskFromDescription(text, language, assigneeId);
      const fields = buildTaskFromAI(result);
      snapshotRef.current = {
        title: fields.title,
        description: fields.descriptionHtml,
        priority: fields.priority,
        dueDate: fields.dueDate,
      };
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
    // Warn before discarding manual edits to any generated field.
    const s = snapshotRef.current;
    const edited =
      s !== null &&
      (current.title !== s.title ||
        current.description !== s.description ||
        current.priority !== s.priority ||
        current.dueDate !== s.dueDate);
    if (edited) {
      setShowRegenerateConfirm(true);
      return;
    }
    runGenerate();
  };

  const handleClear = () => {
    snapshotRef.current = null;
    setHasGenerated(false);
    setProblemText('');
    onClear?.();
  };

  // Hide entirely for non-allowlisted roles (backend also enforces 403).
  if (!canUseTaskGen(user)) return null;

  const len = problemText.length;
  const tooShort = len > 0 && len < MIN_CHARS;
  const counterColor = tooShort ? 'var(--warning)' : 'var(--text-tertiary)';

  return (
    <>
    <div className="ai-taskgen">
      <div className="ai-taskgen__head">
        <div className="ai-taskgen__title">
          <Sparkles size={15} /> Generate Task with AI
        </div>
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

      <p className="ai-taskgen__hint">Describe the problem or task in your own words — the AI writes the title and fills every field.</p>

      <div className="fw fw--surface2">
        <textarea
          className="ai-taskgen__textarea"
          rows={3}
          placeholder={PLACEHOLDERS[language]}
          value={problemText}
          onChange={(e) => setProblemText(e.target.value)}
          maxLength={MAX_CHARS}
          disabled={disabled || busy}
          dir="auto"
        />
      </div>
      <div className="ai-taskgen__counter" style={{ color: counterColor }}>
        {tooShort ? `at least ${MIN_CHARS} characters · ` : ''}{len}/{MAX_CHARS}
      </div>

      <div className="ai-taskgen__actions">
        {!hasGenerated ? (
          <button
            type="button"
            className="tasks-btn tasks-btn--primary"
            style={{ width: 'auto', gap: 8 }}
            onClick={runGenerate}
            disabled={disabled || busy || problemText.trim().length < MIN_CHARS}
          >
            {busy ? <Loader2 size={15} className="ai-spin" /> : <Sparkles size={15} />}
            {busy ? 'Generating…' : 'Generate Task'}
          </button>
        ) : (
          <>
            <button
              type="button"
              className="tasks-btn tasks-btn--primary"
              style={{ width: 'auto', gap: 8 }}
              onClick={handleRegenerate}
              disabled={disabled || busy || problemText.trim().length < MIN_CHARS}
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

    <ConfirmDialog
      open={showRegenerateConfirm}
      title="Regenerate Task"
      message="This will replace your edits. Continue?"
      confirmLabel="Regenerate"
      variant="default"
      onConfirm={() => { setShowRegenerateConfirm(false); runGenerate(); }}
      onCancel={() => setShowRegenerateConfirm(false)}
    />
    </>
  );
}
