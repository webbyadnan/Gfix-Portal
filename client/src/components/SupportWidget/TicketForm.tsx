import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '../ui/GButton';
import { supportApi, SUPPORT_CATEGORIES, type SupportCategory } from '../../api/support';
import { supportKeys } from '../../hooks/useSupport';

export default function TicketForm({
  aiContext,
  onSubmitted,
}: {
  /** Transcript carried over when the user escalated from Ask AI. */
  aiContext?: string;
  onSubmitted: () => void;
}) {
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<SupportCategory>('PORTAL_ISSUE');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const create = useMutation({
    mutationFn: () =>
      supportApi.createTicket({
        subject: subject.trim(),
        category,
        description: description.trim(),
        aiChatContext: aiContext || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: supportKeys.active });
      queryClient.invalidateQueries({ queryKey: supportKeys.mine });
      onSubmitted();
    },
    onError: (err: any) => {
      // 409 means a request is already open — the widget should just show it,
      // so refresh the active ticket and move on rather than blocking here.
      if (err?.response?.status === 409) {
        queryClient.invalidateQueries({ queryKey: supportKeys.active });
        onSubmitted();
        return;
      }
      setError(err?.response?.data?.message ?? 'Could not submit your request. Please try again.');
    },
  });

  const submit = () => {
    if (subject.trim().length < 3) {
      setError('Please give your request a short subject.');
      return;
    }
    if (description.trim().length < 5) {
      setError('Please describe the issue so the team can help.');
      return;
    }
    setError(null);
    create.mutate();
  };

  return (
    <div className="sw-form">
      {aiContext && (
        <div className="sw-note">
          Your chat with the AI assistant will be attached so the team has the full picture.
        </div>
      )}

      <div className="sw-field">
        <label className="sw-label" htmlFor="sw-subject">Subject</label>
        <input
          id="sw-subject"
          className="sw-input"
          value={subject}
          maxLength={150}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Short summary of the issue"
        />
      </div>

      <div className="sw-field">
        <label className="sw-label" htmlFor="sw-category">Category</label>
        <select
          id="sw-category"
          className="sw-select"
          value={category}
          onChange={(e) => setCategory(e.target.value as SupportCategory)}
        >
          {SUPPORT_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>
      </div>

      <div className="sw-field">
        <label className="sw-label" htmlFor="sw-desc">Description</label>
        <textarea
          id="sw-desc"
          className="sw-textarea"
          value={description}
          maxLength={4000}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What happened, and what were you trying to do?"
        />
      </div>

      {error && <div className="sw-error">{error}</div>}

      <Button onClick={submit} loading={create.isPending} fullWidth>
        Submit &amp; Join Queue
      </Button>
    </div>
  );
}
