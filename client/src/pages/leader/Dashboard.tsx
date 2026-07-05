import Sidebar from '../../components/layout/Sidebar';
import Topbar from '../../components/layout/Topbar';
import { useAuth } from '../../hooks/useAuth';

export default function LeaderDashboard() {
  const { user } = useAuth();
  return (
    <div className="app-shell">
      <Sidebar />
      <div className="main-content">
        <Topbar title="Dashboard" />
        <main className="page-area">
          <div className="page-header">
            <div>
              <h1 className="page-title">Welcome, {user?.name} 👋</h1>
              <p className="page-subtitle">GFix Digital — Team Leader View</p>
            </div>
          </div>
          <div style={{ marginTop: 32, padding: 24, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text-muted)', fontSize: 13 }}>
            ✅ Foundation ready. Build Leader Dashboard using Page Build Template next.
          </div>
        </main>
      </div>
    </div>
  );
}
