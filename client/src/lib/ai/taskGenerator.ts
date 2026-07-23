// Shared helper for the AI Task Generator: calls the endpoint and maps the AI
// result onto the create-form's field values. Kept in one place so the Leader
// and CEO create pages stay identical.
import { aiApi, type GeneratedTask, type TaskGenLanguage } from '../../api/ai';

export type FormPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

const PRIORITY_MAP: Record<GeneratedTask['priority'], FormPriority> = {
  Low: 'LOW',
  Medium: 'MEDIUM',
  High: 'HIGH',
};

export interface AppliedTaskFields {
  title: string;
  priority: FormPriority;
  descriptionHtml: string;
  dueDate: string; // YYYY-MM-DD
}

// v2: the user describes the problem; the AI writes the title + all fields.
export async function generateTaskFromDescription(
  problemDescription: string,
  language: TaskGenLanguage,
  assigneeId?: string,
): Promise<GeneratedTask> {
  return aiApi.generateTask({
    problem_description: problemDescription,
    language,
    assignee_id: assigneeId || undefined,
  });
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Fixed Submission Instructions + Notes are hardcoded here — never AI-generated.
const SUBMISSION_HTML =
  '<h3>Submission Instructions</h3>' +
  "<p>Attach a screenshot/recording below this task. If attachment doesn't work, " +
  'upload to Google Drive and paste the link along with file title.</p>' +
  '<p><strong>Notes:</strong> If you have questions, comment them at the end.</p>';

// Build the rich-text description + map title/priority/deadline onto form fields.
export function buildTaskFromAI(r: GeneratedTask): AppliedTaskFields {
  const priority = PRIORITY_MAP[r.priority] ?? 'MEDIUM';
  const dueDate = new Date(Date.now() + r.deadline_days * 86400000).toISOString().slice(0, 10);

  // dir="auto" so Urdu content renders right-to-left when the task is later
  // viewed (outside the editor), while English stays left-to-right.
  const requirements = r.requirements.map((x) => `<li dir="auto">${escapeHtml(x)}</li>`).join('');
  const descriptionHtml =
    `<p dir="auto">${escapeHtml(r.description)}</p>` +
    `<h3>Requirements</h3><ul>${requirements}</ul>` +
    SUBMISSION_HTML;

  return { title: r.title, priority, descriptionHtml, dueDate };
}
