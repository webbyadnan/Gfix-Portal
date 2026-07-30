import { useAuth } from '../../hooks/useAuth';
import { LiveClock } from '../../components/shared/LiveClock';
import PageShell from '../../components/layout/PageShell';
import '../dashboard.css';

export default function LeaderDashboard() {
  const { user } = useAuth();
  return (
    <PageShell title="Dashboard">
      <div className="dash">
        {/* Greeting */}
        <div className="dash-greeting">
          <div>
            <h1 className="dash-greeting__title">Welcome, {user?.name ?? 'Leader'}</h1>
            <p className="dash-greeting__sub">GFix Digital — Team Leader View</p>
          </div>
          <LiveClock />
        </div>
        <div style={{ marginTop: 32, padding: 24, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text-muted)', fontSize: 13 }}>
          ✅ Foundation ready. Build Leader Dashboard using Page Build Template next.
        </div>
      </div>
    </PageShell>
  );
}
