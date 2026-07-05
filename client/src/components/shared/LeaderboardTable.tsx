import { useState } from 'react';
import { type LeaderboardEntry, type CurrentUserPosition, type LeaderboardData } from '../../api/leaderboard';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtPoints(n: number): string {
  return n.toLocaleString();
}

/** First 2 characters of name for avatar placeholder */
function initials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
}

/** Rank medal or plain number */
function rankLabel(rank: number): { label: string; cls: string } {
  if (rank === 1) return { label: '1', cls: 'bg-yellow-400 text-yellow-900 ring-2 ring-yellow-200 dark:ring-yellow-500/30' };
  if (rank === 2) return { label: '2', cls: 'bg-slate-300 text-slate-800 ring-2 ring-slate-200 dark:ring-slate-600/30 dark:bg-slate-400 dark:text-slate-900' };
  if (rank === 3) return { label: '3', cls: 'bg-amber-600 text-amber-50 ring-2 ring-amber-200 dark:ring-amber-700/30 dark:bg-amber-700' };
  return { label: String(rank), cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' };
}

// ─── Avatar ───────────────────────────────────────────────────────────────────

function Avatar({ url, name, size = 36 }: { url: string | null; name: string; size?: number }) {
  const [errored, setErrored] = useState(false);
  if (url && !errored) {
    return (
      <img
        src={url}
        alt={name}
        className="rounded-full object-cover ring-2 ring-slate-100 dark:ring-slate-800"
        style={{ width: size, height: size }}
        onError={() => setErrored(true)}
      />
    );
  }
  return (
    <span
      className="rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center font-semibold text-slate-600 dark:text-slate-300 ring-2 ring-slate-100 dark:ring-slate-800"
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      aria-label={name}
    >
      {initials(name)}
    </span>
  );
}

// ─── Single leaderboard row ───────────────────────────────────────────────────

function LeaderboardRow({
  entry,
  isCurrentUser,
}: {
  entry: LeaderboardEntry | (CurrentUserPosition & { rank: number; userId: string });
  isCurrentUser: boolean;
}) {
  const { label, cls } = rankLabel(entry.rank);
  return (
    <div
      className={`flex items-center px-6 py-4 border-b border-slate-100 dark:border-slate-800/60 last:border-0 transition-colors ${
        isCurrentUser 
          ? 'bg-blue-50/50 dark:bg-blue-900/10' 
          : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/30'
      }`}
      id={`lb-row-${entry.userId ?? 'current'}`}
      aria-current={isCurrentUser ? 'true' : undefined}
    >
      {/* Rank */}
      <div className="flex-shrink-0 w-12 flex justify-center mr-4">
        <span className={`w-8 h-8 flex items-center justify-center rounded-full font-bold text-sm shadow-sm ${cls}`}>
          {label}
        </span>
      </div>

      {/* Identity */}
      <div className="flex-1 flex items-center min-w-0">
        <Avatar url={entry.avatarUrl} name={entry.name} />
        <div className="ml-4 flex flex-col justify-center truncate">
          <div className="flex items-center gap-2">
            <span className={`font-semibold truncate ${isCurrentUser ? 'text-blue-900 dark:text-blue-100' : 'text-slate-900 dark:text-slate-100'}`}>
              {entry.name}
            </span>
            {isCurrentUser && (
              <span className="inline-flex items-center rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                You
              </span>
            )}
          </div>
          {entry.department && (
            <span className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {entry.department}
            </span>
          )}
        </div>
      </div>

      {/* Points */}
      <div className="flex flex-col items-end justify-center ml-4 flex-shrink-0">
        <span className={`text-lg font-bold ${isCurrentUser ? 'text-blue-700 dark:text-blue-400' : 'text-emerald-600 dark:text-emerald-500'}`}>
          {fmtPoints(entry.points)}
        </span>
        <span className="text-[10px] uppercase font-semibold text-slate-400 dark:text-slate-500 tracking-wider">
          pts
        </span>
      </div>
    </div>
  );
}

// ─── Main Table Component ─────────────────────────────────────────────────────

export default function LeaderboardTable({
  data,
  currentUserId,
}: {
  data: LeaderboardData;
  currentUserId: string;
}) {
  return (
    <div className="flex flex-col">
      {/* Top 20 list */}
      <div className="flex flex-col w-full">
        {data.top.length === 0 ? (
          <div className="p-16 text-center flex flex-col items-center justify-center">
            <span className="text-4xl mb-4">🏆</span>
            <p className="text-slate-500 dark:text-slate-400">No points logged yet. Be the first!</p>
          </div>
        ) : (
          <div className="flex flex-col w-full">
            {data.top.map((entry) => (
              <LeaderboardRow
                key={entry.userId}
                entry={entry}
                isCurrentUser={entry.userId === currentUserId}
              />
            ))}
          </div>
        )}
      </div>

      {/* Current user's position if outside top 20 */}
      {!data.currentUser.inTop20 && (
        <div className="mt-8 border-t-4 border-slate-100 dark:border-slate-800/80">
          <div className="px-6 py-3 bg-slate-50 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">Your Position</h3>
          </div>
          <div className="flex flex-col w-full">
            <LeaderboardRow
              entry={{ ...data.currentUser, userId: currentUserId }}
              isCurrentUser={true}
            />
          </div>
        </div>
      )}
    </div>
  );
}
