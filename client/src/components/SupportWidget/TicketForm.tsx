import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Paperclip, Users, X } from 'lucide-react';
import { Button } from '../ui/GButton';
import {
  SUPPORT_PRIORITIES,
  isImageAttachment,
  supportApi,
  type SupportCategory,
  type SupportPriority,
} from '../../api/support';
import { supportKeys } from '../../hooks/useSupport';
import { useAttachmentUpload } from '../../hooks/useAttachmentUpload';
import CategorySelect from './CategorySelect';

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
  const [priority, setPriority] = useState<SupportPriority>('NORMAL');
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const files = useAttachmentUpload(setError);

  // Whether anyone is actually on the other end. Refetched on an interval
  // because the form can sit open for a while before it is submitted, and the
  // answer at submit time is the one that matters.
  const { data: availability } = useQuery({
    queryKey: ['support', 'agents-online'],
    queryFn: supportApi.onlineAgents,
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

  const create = useMutation({
    mutationFn: () =>
      supportApi.createTicket({
        subject: subject.trim(),
        category,
        description: description.trim(),
        priority,
        attachments: files.attachments.length > 0 ? files.attachments : undefined,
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
      {/* Set expectations before they commit. Queueing someone into an empty
          room and leaving them watching a position counter is worse than
          telling them plainly that nobody is on shift. */}
      {availability && (
        <div className="sw-avail" data-online={availability.online > 0}>
          <Users size={13} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            {availability.online > 0
              ? `${availability.names.slice(0, 3).join(', ')}${
                  availability.online > 3 ? ` and ${availability.online - 3} more` : ''
                } ${availability.online === 1 ? 'is' : 'are'} online now.`
              : 'No one from operations is online right now. You can still submit this, and the team will pick it up when they are back.'}
          </span>
        </div>
      )}

      {aiContext && (
        <div className="sw-note">
          Your chat with the AI assistant will be attached so the team has the full picture.
        </div>
      )}

      <div className="sw-field">
        <label className="sw-label" htmlFor="sw-subject">Subject</label>
        <div className="fw"><input
          id="sw-subject"
          className="sw-input"
          value={subject}
          maxLength={150}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Short summary of the issue"
        /></div>
      </div>

      <div className="sw-field">
        <label className="sw-label" htmlFor="sw-category">Category</label>
        <CategorySelect id="sw-category" value={category} onChange={setCategory} />
      </div>

      <div className="sw-field">
        <label className="sw-label" htmlFor="sw-desc">Description</label>
        <div className="fw fw--surface2">
          <textarea
            id="sw-desc"
            className="sw-textarea"
            value={description}
            maxLength={4000}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What happened, and what were you trying to do?"
          />
        </div>
      </div>

      <div className="sw-field">
        <span className="sw-label">Urgency</span>
        <div className="sw-prio-picker" role="group" aria-label="Urgency">
          {SUPPORT_PRIORITIES.map((p) => (
            <button
              key={p.value}
              type="button"
              data-active={priority === p.value}
              data-level={p.value}
              onClick={() => setPriority(p.value)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="sw-field">
        <span className="sw-label">Screenshots (optional)</span>
        <input type="file" multiple hidden ref={files.inputRef} onChange={files.onInputChange} />
        <button
          type="button"
          className="sw-attach-btn"
          onClick={files.openPicker}
          disabled={files.full || files.uploading}
        >
          <Paperclip size={14} />
          {files.uploading ? 'Uploading…' : files.full ? 'Limit reached' : 'Attach a file'}
        </button>
        {files.attachments.length > 0 && (
          <div className="sw-pending" style={{ padding: 0 }}>
            {files.attachments.map((a) => (
              <span className="sw-pending-chip" key={a.url}>
                {isImageAttachment(a) ? (
                  <img src={a.url} alt="" className="sw-pending-thumb" />
                ) : (
                  <Paperclip size={12} />
                )}
                <span className="sw-pending-name">{a.name}</span>
                <button
                  type="button"
                  className="sw-pending-x"
                  onClick={() => files.remove(a.url)}
                  aria-label={`Remove ${a.name}`}
                >
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {error && <div className="sw-error">{error}</div>}

      <Button onClick={submit} loading={create.isPending} disabled={files.uploading} fullWidth>
        Submit &amp; Join Queue
      </Button>
    </div>
  );
}
