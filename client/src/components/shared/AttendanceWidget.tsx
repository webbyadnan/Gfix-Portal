import { useState } from 'react';
import { useQueryClient, useQuery } from '@tanstack/react-query';
import { Check, Circle, Clock, LogIn, LogOut } from 'lucide-react';
import { attendanceApi } from '../../api/attendance';
import { useAppMutation } from '../../hooks/useAppMutation';
import { GSpinner } from '../ui/GSpinner';
import { GEmptyState } from '../ui/GEmptyState';

function formatTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
}

/** Shared attendance widget — used on Team and Leader dashboards */
export function AttendanceWidget() {
  const qc = useQueryClient();
  const [checkingOut, setCheckingOut] = useState(false);
  const [note, setNote] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['attendance', 'streak'],
    queryFn: attendanceApi.getMyStreak,
    retry: 1,
  });

  const checkInMutation = useAppMutation({
    mutationFn: attendanceApi.checkIn,
    successMessage: 'Checked in successfully!',
    onSuccess: (data) => {
      qc.setQueryData(['attendance', 'streak'], (old: any) => {
        if (!old) return old;
        return { ...old, today: data };
      });
    },
  });

  const checkOutMutation = useAppMutation({
    mutationFn: () => attendanceApi.checkOut(note),
    successMessage: 'Checked out successfully!',
    onSuccess: (data) => {
      qc.setQueryData(['attendance', 'streak'], (old: any) => {
        if (!old) return old;
        return { ...old, today: data };
      });
      setCheckingOut(false);
      setNote('');
    },
  });

  if (isLoading) {
    return (
      <div className="attend-widget">
        <div className="attend-widget__label">Today's Attendance</div>
        <div style={{ display: 'flex', justifyContent: 'center', padding: 32 }}>
          <GSpinner size="md" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="attend-widget">
        <div className="attend-widget__label">Today's Attendance</div>
        <GEmptyState
          icon={Circle}
          title="Connection Error"
          description="Could not load attendance status."
          action={
            <button className="dash-btn dash-btn--ghost" style={{ width: 'auto', padding: '7px 18px' }} onClick={() => refetch()}>
              Retry
            </button>
          }
        />
      </div>
    );
  }

  const today      = data?.today ?? null;
  const checkedIn  = !!today?.checkIn;
  const checkedOut = !!today?.checkOut;

  return (
    <div className="attend-widget">
      <div className="attend-widget__label">Today's Attendance</div>

      {/* Status area */}
      <div className="attend-widget__status-area">
        {checkedIn ? (
          <>
            <div className="attend-widget__circle attend-widget__circle--checked-in">
              <Check size={28} />
            </div>
            <span className="attend-widget__status-text attend-widget__status-text--in">
              Checked in at {formatTime(today?.checkIn)}
            </span>
          </>
        ) : (
          <>
            <div className="attend-widget__circle attend-widget__circle--out">
              <Clock size={28} />
            </div>
            <span className="attend-widget__status-text">Not checked in yet</span>
          </>
        )}
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {!checkedIn && (
          <button
            id="btn-checkin"
            className="dash-btn dash-btn--accent"
            onClick={() => checkInMutation.mutate()}
            disabled={checkInMutation.isPending}
          >
            {checkInMutation.isPending ? <GSpinner size="sm" color="var(--bg-base)" /> : <LogIn size={15} />}
            {checkInMutation.isPending ? 'Checking in…' : 'Check in'}
          </button>
        )}

        {checkedIn && !checkedOut && !checkingOut && (
          <button
            id="btn-checkout-start"
            className="dash-btn dash-btn--ghost"
            onClick={() => setCheckingOut(true)}
          >
            <LogOut size={15} />
            Check out
          </button>
        )}

        {checkingOut && (
          <div className="attend-checkout-note">
            <label htmlFor="summary-note" style={{ fontSize: 12, color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)' }}>
              Work summary (optional)
            </label>
            <textarea
              id="summary-note"
              placeholder="What did you work on today?"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              autoFocus
            />
            <div className="attend-checkout-note__actions">
              <button
                id="btn-checkout-cancel"
                className="dash-btn dash-btn--ghost"
                onClick={() => { setCheckingOut(false); setNote(''); }}
                style={{ flex: 1 }}
              >
                Cancel
              </button>
              <button
                id="btn-checkout-submit"
                className="dash-btn dash-btn--accent"
                onClick={() => checkOutMutation.mutate()}
                disabled={checkOutMutation.isPending}
                style={{ flex: 1 }}
              >
                {checkOutMutation.isPending ? <GSpinner size="sm" color="var(--bg-base)" /> : null}
                {checkOutMutation.isPending ? 'Submitting…' : 'Check out'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Streak dots */}
      {data && (
        <div className="streak-section">
          <div>
            <div style={{ fontSize: 10, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-tertiary)', marginBottom: 6 }}>
              Last 7 days
            </div>
            <div className="streak-dots">
              {data.lastSevenDays.map((d) => (
                <span
                  key={d.date}
                  className={`streak-dot${d.present ? ' streak-dot--present' : ''}`}
                  title={d.date}
                />
              ))}
            </div>
          </div>
          <div className="streak-count">
            <div className="streak-count__num">{data.streak}</div>
            <div className="streak-count__label">day streak</div>
          </div>
        </div>
      )}
    </div>
  );
}
