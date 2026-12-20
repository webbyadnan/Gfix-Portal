import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Star } from 'lucide-react';
import { Button } from '../ui/GButton';
import { supportApi, type SupportTicket } from '../../api/support';
import { supportKeys } from '../../hooks/useSupport';

/** Path B, step 4 — shown once the chat has been closed by either party. */
export default function StarRating({
  ticket,
  onDone,
}: {
  ticket: SupportTicket;
  onDone: () => void;
}) {
  const [stars, setStars] = useState(0);
  const [hover, setHover] = useState(0);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const rate = useMutation({
    mutationFn: () => supportApi.rateTicket(ticket.id, stars, note.trim() || undefined),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: supportKeys.mine });
      queryClient.invalidateQueries({ queryKey: supportKeys.ticket(ticket.id) });
      onDone();
    },
    onError: (err: any) => {
      // Already rated — nothing to fix, so treat it as done rather than
      // trapping the user on a screen they can't get past.
      if (err?.response?.status === 409) {
        onDone();
        return;
      }
      setError(err?.response?.data?.message ?? 'Could not save your rating.');
    },
  });

  const active = hover || stars;

  return (
    <div className="sw-center">
      <div className="sw-pulse" style={{ background: 'var(--success-muted)', color: 'var(--success)', animation: 'none' }}>
        <CheckCircle2 size={24} />
      </div>

      <div>
        <h3 style={{ margin: 0, fontSize: 'var(--text-md)', fontWeight: 600, color: 'var(--text-primary)' }}>
          Chat Ended
        </h3>
        <p style={{ margin: '4px 0 0', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
          How was your support experience?
        </p>
      </div>

      <div className="sw-stars" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            className="sw-star"
            data-on={n <= active}
            aria-label={`${n} star${n > 1 ? 's' : ''}`}
            onMouseEnter={() => setHover(n)}
            onClick={() => { setStars(n); setError(null); }}
          >
            <Star size={26} fill={n <= active ? 'currentColor' : 'none'} />
          </button>
        ))}
      </div>

      <div className="fw fw--surface2">
        <textarea
          className="sw-textarea"
          style={{ minHeight: 64 }}
          placeholder="Leave a note (optional)"
          value={note}
          maxLength={1000}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      {error && <div className="sw-error">{error}</div>}

      <div className="sw-actions" style={{ width: '100%' }}>
        <Button variant="ghost" onClick={onDone}>Skip</Button>
        <Button
          onClick={() => {
            if (stars === 0) { setError('Pick a star rating first.'); return; }
            rate.mutate();
          }}
          loading={rate.isPending}
        >
          Submit Rating
        </Button>
      </div>
    </div>
  );
}
