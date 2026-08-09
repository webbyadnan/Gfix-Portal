import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Clock } from 'lucide-react';
import { Button } from '../ui/GButton';
import { supportApi, categoryLabel, type SupportTicket } from '../../api/support';
import { supportKeys, useTicker } from '../../hooks/useSupport';
import { timeAgo } from './supportFormat';

export default function QueueWaiting({ ticket }: { ticket: SupportTicket }) {
  const queryClient = useQueryClient();
  // Keeps "Submitted just now" advancing to "1m ago" without a refetch.
  useTicker(30_000);

  const cancel = useMutation({
    mutationFn: () => supportApi.cancelTicket(ticket.id),
    // Settled, not onSuccess: a 409 means an agent accepted mid-click, and the
    // widget still needs to refresh to show the live chat instead.
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: supportKeys.active });
      queryClient.invalidateQueries({ queryKey: supportKeys.mine });
    },
  });

  return (
    <div className="sw-center">
      <div className="sw-pulse"><Clock size={24} /></div>

      <div>
        <div className="sw-position">
          {ticket.queuePosition != null ? `#${ticket.queuePosition}` : '—'}
        </div>
        <div className="sw-position-label">Position in queue</div>
      </div>

      <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
        The support team will be with you shortly.
      </p>

      <div className="sw-ticketmeta">
        <div className="sw-meta-row">
          <span className="sw-meta-key">Ticket</span>
          <span className="sw-meta-val sw-ticketno">{ticket.ticketNumber}</span>
        </div>
        <div className="sw-meta-row">
          <span className="sw-meta-key">Category</span>
          <span className="sw-meta-val">{categoryLabel(ticket.category)}</span>
        </div>
        <div className="sw-meta-row">
          <span className="sw-meta-key">Submitted</span>
          <span className="sw-meta-val">{timeAgo(ticket.createdAt)}</span>
        </div>
      </div>

      <Button variant="ghost" onClick={() => cancel.mutate()} loading={cancel.isPending} fullWidth>
        Cancel &amp; Exit
      </Button>
    </div>
  );
}
