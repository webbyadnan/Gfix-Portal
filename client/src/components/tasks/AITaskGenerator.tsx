import { useState } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';
import { useToast } from '../ui/Toast';
import { generateTaskDetails, buildTaskFromAI, type AppliedTaskFields } from '../../lib/ai/taskGenerator';
import type { TaskGenLanguage } from '../../api/ai';
import './AITaskGenerator.css';

interface AITaskGeneratorProps {
  title: string;
  onTitleChange: (title: string) => void;
  assigneeId?: string;
  /** Notified while a generation is in flight so the parent can show skeletons. */
  onGeneratingChange?: (generating: boolean) => void;
  /** Called with the mapped form fields once generation succeeds. */
  onApply: (fields: AppliedTaskFields, meta: { language: TaskGenLanguage }) => void;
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
  onGeneratingChange,
  onApply,
  disabled,
}: AITaskGeneratorProps) {
  const [language, setLanguage] = useState<TaskGenLanguage>('en');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const handleGenerate = async () => {
    if (title.trim().length < 3) {
      toast.error('Enter a task title first (at least 3 characters).');
      return;
    }
    setBusy(true);
    onGeneratingChange?.(true);
    try {
      const result = await generateTaskDetails(title, language, assigneeId);
      onApply(buildTaskFromAI(result), { language });
    } catch {
      toast.error('AI generation failed. Please try again.');
    } finally {
      setBusy(false);
      onGeneratingChange?.(false);
    }
  };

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
        <button
          type="button"
          className="tasks-btn tasks-btn--primary"
          style={{ width: 'auto', gap: 8 }}
          onClick={handleGenerate}
          disabled={disabled || busy}
        >
          {busy ? <Loader2 size={15} className="ai-spin" /> : <Sparkles size={15} />}
          {busy ? 'Generating…' : 'Generate'}
        </button>
      </div>
    </div>
  );
}
