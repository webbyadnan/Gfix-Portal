import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { GAvatar } from '../../components/ui/GAvatar';
import { categoryLabel, supportApi, type SupportAnalytics as Analytics } from '../../api/support';

const RANGES = [7, 30, 90];

/**
 * Team-wide support reporting. Rendered for OM/Sub-OM as a dashboard tab and
 * for the CEO as its own page, from one component so the two cannot drift.
 *
 * Every figure here is an aggregate. Nothing on this page reveals a ticket, a
 * transcript, or what any individual said to support, which is what makes it
 * safe to show an executive.
 */

/** Durations arrive in seconds and span "40s" to "3h". */
function duration(seconds: number | null): string {
  if (seconds == null) return '—';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}

/** "12 Aug" — the axis needs to stay readable at 90 points. */
function shortDate(iso: string): string {
  const [, m, d] = iso.split('-');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${Number(d)} ${months[Number(m) - 1]}`;
}

const CLOSE_REASON_LABELS: Record<string, string> = {
  agent: 'Closed by agent',
  user: 'Closed by user',
  inactivity: 'Auto-closed, no reply',
  // Tickets closed before closeReason was recorded. Naming it honestly beats
  // showing a raw "unknown" or silently dropping the rows from the total.
  unknown: 'Not recorded',
};

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="sd-kpi">
      <div className="sd-kpi-label">{label}</div>
      <div className="sd-kpi-value">{value}</div>
      {sub && <div className="sd-kpi-sub">{sub}</div>}
    </div>
  );
}

function MagnitudeRows({ rows }: { rows: { label: string; count: number }[] }) {
  const max = Math.max(...rows.map((r) => r.count), 1);
  return (
    <div className="sd-magnitude">
      {rows.map((r) => (
        <div className="sd-mag-row" key={r.label}>
          <span className="sd-mag-label">{r.label}</span>
          <span className="sd-mag-track">
            <span className="sd-mag-fill" style={{ width: `${(r.count / max) * 100}%` }} />
          </span>
          {/* Value always visible, so the bar is never the only way to read it. */}
          <span className="sd-mag-value">{r.count}</span>
        </div>
      ))}
    </div>
  );
}

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="sd-tooltip">
      <div className="sd-tooltip-date">{shortDate(String(label))}</div>
      {payload.map((p: any) => (
        <div className="sd-tooltip-row" key={p.dataKey}>
          <span className="sd-legend-swatch" style={{ background: p.stroke }} />
          {p.dataKey === 'raised' ? 'Raised' : 'Closed'}: {p.value}
        </div>
      ))}
    </div>
  );
}

export default function SupportAnalytics() {
  const [days, setDays] = useState(30);

  const { data, isLoading } = useQuery<Analytics>({
    queryKey: ['support', 'analytics', days],
    queryFn: () => supportApi.analytics(days),
  });

  if (isLoading || !data) return <div className="sw-empty">Loading analytics…</div>;

  const { totals, timings, ratings } = data;
  const deflectionNote =
    totals.raised > 0
      ? `${Math.round((totals.aiEscalated / totals.raised) * 100)}% came from an AI chat`
      : undefined;

  return (
    <div className="sd-analytics">
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <div className="sd-range" role="group" aria-label="Time range">
          {RANGES.map((r) => (
            <button key={r} type="button" data-active={days === r} onClick={() => setDays(r)}>
              {r}d
            </button>
          ))}
        </div>
      </div>

      <div className="sd-kpis">
        <Kpi label="Raised" value={String(totals.raised)} sub={deflectionNote} />
        <Kpi label="Closed" value={String(totals.closed)} />
        <Kpi label="Open now" value={String(totals.openNow)} sub="right now, not the range" />
        <Kpi label="Avg wait" value={duration(timings.avgWaitSeconds)} sub="raised to accepted" />
        <Kpi
          label="Avg first reply"
          value={duration(timings.avgFirstResponseSeconds)}
          sub="accepted to first message"
        />
        <Kpi
          label="Avg resolution"
          value={duration(timings.avgResolutionSeconds)}
          sub="accepted to closed"
        />
        <Kpi
          label="Avg rating"
          value={ratings.average != null ? `${ratings.average.toFixed(2)}★` : '—'}
          sub={`${ratings.count} rating${ratings.count === 1 ? '' : 's'}`}
        />
        <Kpi label="Cancelled" value={String(totals.cancelled)} sub="left the queue" />
      </div>

      <div className="sd-chartcard">
        <p className="sd-chart-title">Ticket volume</p>
        <p className="sd-chart-sub">Raised and closed per day, last {data.days} days</p>

        {/* Legend text carries identity, so the series are distinguishable
            without relying on colour. */}
        <div className="sd-legend">
          <span className="sd-legend-item">
            <span className="sd-legend-swatch" style={{ background: 'var(--chart-s1)' }} />
            Raised ({totals.raised})
          </span>
          <span className="sd-legend-item">
            <span className="sd-legend-swatch" style={{ background: 'var(--chart-s2)' }} />
            Closed ({totals.closed})
          </span>
        </div>

        <div style={{ width: '100%', height: 260 }}>
          <ResponsiveContainer>
            <LineChart data={data.volume} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={shortDate}
                stroke="var(--text-tertiary)"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                // 30 or 90 labels would overlap into mush; recharts thins them.
                interval="preserveStartEnd"
                minTickGap={28}
              />
              <YAxis
                stroke="var(--text-tertiary)"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                // Ticket counts are whole numbers; the default scale invents 0.5.
                allowDecimals={false}
              />
              <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'var(--border-bright)' }} />
              <Line
                type="monotone"
                dataKey="raised"
                stroke="var(--chart-s1)"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4 }}
              />
              <Line
                type="monotone"
                dataKey="closed"
                stroke="var(--chart-s2)"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: 'var(--space-5)',
        }}
      >
        <div className="sd-chartcard">
          <p className="sd-chart-title">By category</p>
          <p className="sd-chart-sub">What people are asking about</p>
          {data.categories.length === 0 ? (
            <div className="sw-empty">No tickets in this range.</div>
          ) : (
            <MagnitudeRows
              rows={data.categories.map((c) => ({ label: categoryLabel(c.category), count: c.count }))}
            />
          )}
        </div>

        <div className="sd-chartcard">
          <p className="sd-chart-title">How chats ended</p>
          <p className="sd-chart-sub">Closed tickets only</p>
          {data.closeReasons.length === 0 ? (
            <div className="sw-empty">No closed tickets in this range.</div>
          ) : (
            <MagnitudeRows
              rows={data.closeReasons.map((r) => ({
                label: CLOSE_REASON_LABELS[r.reason] ?? r.reason,
                count: r.count,
              }))}
            />
          )}
        </div>
      </div>

      <div className="sd-chartcard">
        <p className="sd-chart-title">Agents</p>
        <p className="sd-chart-sub">Tickets closed in this range</p>
        {data.agents.length === 0 ? (
          <div className="sw-empty">No tickets were handled in this range.</div>
        ) : (
          <div className="sd-tablewrap">
            <table className="sd-table">
              <thead>
                <tr>
                  <th>Agent</th>
                  <th className="num">Handled</th>
                  <th className="num">Avg resolution</th>
                  <th className="num">Rating</th>
                </tr>
              </thead>
              <tbody>
                {data.agents.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <span className="sd-agentcell">
                        <GAvatar size="xs" name={a.name} src={a.avatarUrl} />
                        {a.name}
                      </span>
                    </td>
                    <td className="num">{a.handled}</td>
                    <td className="num">{duration(a.avgResolutionSeconds)}</td>
                    <td className="num">
                      {a.avgStars != null ? `${a.avgStars.toFixed(2)}★ (${a.ratingCount})` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
