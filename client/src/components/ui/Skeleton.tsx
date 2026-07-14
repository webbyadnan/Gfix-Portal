import './Skeleton.css';

interface SkeletonProps {
  className?: string;
  width?: string | number;
  height?: string | number;
  circle?: boolean;
  style?: React.CSSProperties;
}

export function Skeleton({ className = '', width, height, circle, style }: SkeletonProps) {
  return (
    <div
      className={`skeleton ${circle ? 'skeleton--circle' : ''} ${className}`}
      style={{ width, height, ...style }}
    />
  );
}

/* ── Stat card skeleton ─────────────────────────────────────────────────── */
export function StatCardSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="dash-stats">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton-card">
          <div className="skeleton-card__row">
            <Skeleton width="40%" height={10} />
            <Skeleton width={28} height={28} className="skeleton--rounded" />
          </div>
          <Skeleton width="30%" height={28} />
          <Skeleton width="50%" height={10} />
        </div>
      ))}
    </div>
  );
}

/* ── Task row skeleton ──────────────────────────────────────────────────── */
export function TaskRowSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="dash-task-list">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton-task-row">
          <Skeleton width={16} height={16} className="skeleton--rounded" />
          <div className="skeleton-task-row__body">
            <Skeleton width="60%" height={13} />
            <Skeleton width="25%" height={10} />
          </div>
          <Skeleton width={50} height={10} />
        </div>
      ))}
    </div>
  );
}

/* ── Project card skeleton ──────────────────────────────────────────────── */
export function ProjectCardSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="skeleton-project-grid">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton-card">
          <div className="skeleton-card__row">
            <Skeleton width="70%" height={14} />
            <Skeleton width={56} height={18} className="skeleton--rounded" />
          </div>
          <Skeleton width="100%" height={6} className="skeleton--rounded" />
          <div className="skeleton-card__row">
            <div className="skeleton-card__avatars">
              {Array.from({ length: 3 }).map((_, j) => (
                <Skeleton key={j} width={24} height={24} circle />
              ))}
            </div>
            <Skeleton width="30%" height={10} />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── People card skeleton ───────────────────────────────────────────────── */
export function PeopleCardSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="skeleton-people-grid">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton-card skeleton-card--center">
          <Skeleton width={48} height={48} circle />
          <Skeleton width="60%" height={13} style={{ margin: '0 auto' }} />
          <Skeleton width="80%" height={10} style={{ margin: '0 auto' }} />
          <div className="skeleton-card__row" style={{ justifyContent: 'center' }}>
            <Skeleton width={48} height={18} className="skeleton--rounded" />
            <Skeleton width={56} height={18} className="skeleton--rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── Department card skeleton ───────────────────────────────────────────── */
export function DeptCardSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="dept-grid">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton-card">
          <Skeleton width="50%" height={14} />
          <Skeleton width="35%" height={10} />
          <div className="skeleton-divider" />
          <div className="skeleton-card__col" style={{ gap: 6 }}>
            <div className="skeleton-card__row">
              <Skeleton width="40%" height={10} />
              <Skeleton width={20} height={10} />
            </div>
            <div className="skeleton-card__row">
              <Skeleton width="45%" height={10} />
              <Skeleton width={20} height={10} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── Announcement card skeleton ─────────────────────────────────────────── */
export function AnnouncementCardSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="skeleton-ann-list">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton-ann-card">
          <div className="skeleton-card__row">
            <Skeleton width={10} height={10} circle />
            <Skeleton width="75%" height={13} />
          </div>
          <Skeleton width="90%" height={10} />
          <Skeleton width="40%" height={10} />
        </div>
      ))}
    </div>
  );
}

/* ── Table skeleton (for p6-table / reviews) ────────────────────────────── */
export function P6TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="p6-table-wrap">
      <table className="p6-table">
        <thead>
          <tr>
            {Array.from({ length: cols }).map((_, j) => (
              <th key={j}><Skeleton width="70%" height={10} /></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, i) => (
            <tr key={i}>
              {Array.from({ length: cols }).map((_, j) => (
                <td key={j}><Skeleton width={`${60 + Math.random() * 30}%`} height={13} /></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ── Table skeleton (for tasks-table) ───────────────────────────────────── */
export function TasksTableSkeleton({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="skeleton-tasks-table">
      <div className="skeleton-tasks-table__head">
        {Array.from({ length: cols }).map((_, j) => (
          <Skeleton key={j} width="70%" height={10} />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton-tasks-table__row">
          {Array.from({ length: cols }).map((_, j) => (
            <Skeleton key={j} width={`${55 + Math.random() * 35}%`} height={13} />
          ))}
        </div>
      ))}
    </div>
  );
}

/* ── Review card skeleton ───────────────────────────────────────────────── */
export function ReviewCardSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="skeleton-review-list">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton-card">
          <div className="skeleton-card__row">
            <Skeleton width="50%" height={13} />
            <Skeleton width={60} height={18} className="skeleton--rounded" />
          </div>
          <div className="skeleton-card__row">
            <Skeleton width="30%" height={10} />
            <Skeleton width="20%" height={10} />
          </div>
          <Skeleton width="100%" height={10} />
          <Skeleton width="80%" height={10} />
        </div>
      ))}
    </div>
  );
}

/* ── Review member card skeleton (leader overview) ──────────────────────── */
export function ReviewMemberCardSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="review-overview-grid">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton-card skeleton-card--center">
          <Skeleton width={40} height={40} circle />
          <Skeleton width="55%" height={13} style={{ margin: '0 auto' }} />
          <Skeleton width="35%" height={10} style={{ margin: '0 auto' }} />
          <Skeleton width={80} height={18} className="skeleton--rounded" />
        </div>
      ))}
    </div>
  );
}

/* ── Team table skeleton ────────────────────────────────────────────────── */
export function TeamTableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="skeleton-card" style={{ padding: 0, overflow: 'hidden' }}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton-team-row">
          <Skeleton width={32} height={32} circle />
          <div className="skeleton-team-row__body">
            <Skeleton width="40%" height={13} />
            <Skeleton width="55%" height={10} />
          </div>
          <Skeleton width={60} height={18} className="skeleton--rounded" />
          <Skeleton width={70} height={10} />
          <Skeleton width={64} height={28} className="skeleton--rounded" />
        </div>
      ))}
    </div>
  );
}

/* ── Dashboard skeleton (full page) ─────────────────────────────────────── */
export function DashboardSkeleton({ statCount = 3 }: { statCount?: number }) {
  return (
    <div className="dash" style={{ gap: 28 }}>
      {/* Greeting */}
      <div className="skeleton-card__row" style={{ justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Skeleton width={200} height={24} />
          <Skeleton width={140} height={12} />
        </div>
        <Skeleton width={160} height={56} className="skeleton--rounded" />
      </div>
      <StatCardSkeleton count={statCount} />
      <div className="skeleton-dash-body">
        <div className="skeleton-dash-main">
          <Skeleton width="40%" height={14} />
          <TaskRowSkeleton rows={5} />
        </div>
        <div className="skeleton-dash-side">
          <Skeleton width="50%" height={14} />
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="skeleton-performer-row">
              <Skeleton width={22} height={22} circle />
              <Skeleton width="50%" height={12} />
              <Skeleton width={40} height={12} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── Original TableSkeleton (kept for backwards compat) ─────────────────── */
export function TableSkeleton({ rows = 5, cols = 4 }: { rows?: number; cols?: number }) {
  return (
    <div className="card">
      <div className="table-wrap">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="skeleton-table-row">
            {Array.from({ length: cols }).map((_, j) => (
              <Skeleton key={j} className="skeleton-table-cell" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Task detail skeleton ──────────────────────────────────────────────── */
export function TaskDetailSkeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 800 }}>
      <Skeleton width={80} height={12} />
      <div className="skeleton-card">
        <div className="skeleton-card__row" style={{ justifyContent: 'space-between' }}>
          <Skeleton width="50%" height={18} />
          <Skeleton width={80} height={20} className="skeleton--rounded" />
        </div>
        <Skeleton width="100%" height={12} />
        <Skeleton width="80%" height={12} />
        <div className="skeleton-divider" />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14 }}>
          <Skeleton width="80%" height={10} />
          <Skeleton width="70%" height={10} />
          <Skeleton width="60%" height={10} />
        </div>
      </div>
      <div className="skeleton-card">
        <Skeleton width="30%" height={14} />
        <div className="skeleton-card__row" style={{ gap: 20 }}>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, flex: 1 }}>
              <Skeleton width={28} height={28} circle />
              <Skeleton width="80%" height={8} />
            </div>
          ))}
        </div>
        <Skeleton width="40%" height={32} className="skeleton--rounded" />
      </div>
      <div className="skeleton-card">
        <Skeleton width="25%" height={14} />
        <Skeleton width="100%" height={80} />
      </div>
    </div>
  );
}

/* ── Project detail skeleton ───────────────────────────────────────────── */
export function ProjectDetailSkeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <Skeleton width={80} height={12} />
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 20, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="skeleton-card">
            <div className="skeleton-card__row" style={{ justifyContent: 'space-between' }}>
              <Skeleton width="50%" height={18} />
              <Skeleton width={60} height={18} className="skeleton--rounded" />
            </div>
            <Skeleton width="90%" height={12} />
            <Skeleton width="100%" height={6} className="skeleton--rounded" />
            <div className="skeleton-card__row">
              <Skeleton width="30%" height={10} />
              <Skeleton width="25%" height={10} />
            </div>
          </div>
          <div className="skeleton-card" style={{ minHeight: 300 }}>
            <Skeleton width="30%" height={14} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 12 }}>
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <Skeleton width="70%" height={12} />
                  {Array.from({ length: 2 }).map((_, j) => (
                    <div key={j} className="skeleton-card" style={{ padding: 10, gap: 6 }}>
                      <Skeleton width="90%" height={10} />
                      <Skeleton width="60%" height={8} />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="skeleton-card">
          <Skeleton width="40%" height={14} />
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton-team-row" style={{ padding: '10px 0' }}>
              <Skeleton width={28} height={28} circle />
              <div className="skeleton-team-row__body">
                <Skeleton width="60%" height={12} />
                <Skeleton width="40%" height={9} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── Announcement detail skeleton ──────────────────────────────────────── */
export function AnnouncementDetailSkeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 700 }}>
      <Skeleton width={80} height={12} />
      <div className="skeleton-card">
        <Skeleton width="70%" height={22} />
        <div className="skeleton-card__row">
          <Skeleton width={32} height={32} circle />
          <Skeleton width="30%" height={12} />
          <Skeleton width="15%" height={10} />
        </div>
        <div className="skeleton-divider" />
        <Skeleton width="100%" height={12} />
        <Skeleton width="95%" height={12} />
        <Skeleton width="85%" height={12} />
        <Skeleton width="90%" height={12} />
        <Skeleton width="60%" height={12} />
      </div>
    </div>
  );
}

/* ── Review detail skeleton ────────────────────────────────────────────── */
export function ReviewDetailSkeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 700 }}>
      <Skeleton width={80} height={12} />
      <div className="skeleton-card">
        <div className="skeleton-card__row" style={{ gap: 14 }}>
          <Skeleton width={48} height={48} circle />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Skeleton width="40%" height={14} />
            <Skeleton width="30%" height={10} />
          </div>
          <Skeleton width={60} height={24} className="skeleton--rounded" />
        </div>
        <div className="skeleton-divider" />
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="skeleton-card__row" style={{ justifyContent: 'space-between' }}>
            <Skeleton width="35%" height={10} />
            <Skeleton width="50%" height={8} />
          </div>
        ))}
      </div>
      <div className="skeleton-card">
        <Skeleton width="25%" height={14} />
        <Skeleton width="100%" height={60} />
      </div>
    </div>
  );
}

/* ── Department detail skeleton ────────────────────────────────────────── */
export function DepartmentDetailSkeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 700 }}>
      <Skeleton width={80} height={12} />
      <div className="skeleton-card">
        <div className="skeleton-card__row" style={{ gap: 12 }}>
          <Skeleton width={40} height={40} className="skeleton--rounded" />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Skeleton width="40%" height={16} />
            <Skeleton width="25%" height={10} />
          </div>
        </div>
        <div className="skeleton-card__row">
          <Skeleton width="30%" height={10} />
          <Skeleton width="20%" height={10} />
        </div>
      </div>
      <div className="skeleton-card" style={{ padding: 0, overflow: 'hidden' }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="skeleton-team-row">
            <Skeleton width={32} height={32} circle />
            <div className="skeleton-team-row__body">
              <Skeleton width="45%" height={12} />
              <Skeleton width="30%" height={9} />
            </div>
            <Skeleton width={70} height={26} className="skeleton--rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Member detail skeleton ────────────────────────────────────────────── */
export function MemberDetailSkeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 700 }}>
      <Skeleton width={80} height={12} />
      <div className="skeleton-card" style={{ alignItems: 'center', textAlign: 'center' }}>
        <Skeleton width={72} height={72} circle />
        <Skeleton width="35%" height={16} style={{ margin: '0 auto' }} />
        <Skeleton width="45%" height={10} style={{ margin: '0 auto' }} />
        <div className="skeleton-card__row" style={{ justifyContent: 'center' }}>
          <Skeleton width={60} height={18} className="skeleton--rounded" />
          <Skeleton width={70} height={18} className="skeleton--rounded" />
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        <div className="skeleton-card" style={{ alignItems: 'center' }}>
          <Skeleton width="50%" height={10} />
          <Skeleton width={36} height={28} />
        </div>
        <div className="skeleton-card" style={{ alignItems: 'center' }}>
          <Skeleton width="50%" height={10} />
          <Skeleton width={36} height={28} />
        </div>
      </div>
      <div className="skeleton-card">
        <Skeleton width="30%" height={14} />
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="skeleton-task-row">
            <Skeleton width={14} height={14} className="skeleton--rounded" />
            <div className="skeleton-task-row__body">
              <Skeleton width="60%" height={12} />
            </div>
            <Skeleton width={50} height={14} />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Review create form skeleton ───────────────────────────────────────── */
export function ReviewCreateSkeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 600 }}>
      <Skeleton width={80} height={12} />
      <Skeleton width="50%" height={20} />
      <div className="skeleton-card" style={{ alignItems: 'center' }}>
        <Skeleton width={56} height={56} circle />
        <Skeleton width="30%" height={14} style={{ margin: '0 auto' }} />
        <Skeleton width="40%" height={10} style={{ margin: '0 auto' }} />
      </div>
      <div className="skeleton-card">
        <Skeleton width="20%" height={10} />
        <Skeleton width="100%" height={36} className="skeleton--rounded" />
      </div>
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="skeleton-card">
          <Skeleton width="40%" height={12} />
          <Skeleton width="100%" height={8} className="skeleton--rounded" />
          <div className="skeleton-card__row" style={{ justifyContent: 'space-between' }}>
            <Skeleton width={12} height={12} />
            <Skeleton width={12} height={12} />
          </div>
        </div>
      ))}
      <div className="skeleton-card">
        <Skeleton width="20%" height={10} />
        <Skeleton width="100%" height={80} />
      </div>
      <div className="skeleton-card__row" style={{ justifyContent: 'flex-end' }}>
        <Skeleton width={80} height={32} className="skeleton--rounded" />
        <Skeleton width={100} height={32} className="skeleton--rounded" />
      </div>
    </div>
  );
}

/* ── OM tasks page skeleton ────────────────────────────────────────────── */
export function OmTasksSkeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 1280 }}>
      <div className="skeleton-card__row" style={{ justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Skeleton width={160} height={22} />
          <Skeleton width={120} height={11} />
        </div>
      </div>
      <StatCardSkeleton count={4} />
      <div className="skeleton-card">
        <div className="skeleton-card__row" style={{ gap: 12 }}>
          <Skeleton width={120} height={32} className="skeleton--rounded" />
          <Skeleton width={100} height={32} className="skeleton--rounded" />
          <Skeleton width={110} height={32} className="skeleton--rounded" />
        </div>
      </div>
      <P6TableSkeleton rows={6} cols={7} />
    </div>
  );
}

/* ── OM leave page skeleton ────────────────────────────────────────────── */
export function OmLeaveSkeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 900 }}>
      <div className="skeleton-card__row" style={{ justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Skeleton width={140} height={22} />
          <Skeleton width={100} height={11} />
        </div>
        <Skeleton width={100} height={32} className="skeleton--rounded" />
      </div>
      <div className="skeleton-card__row">
        <Skeleton width={80} height={30} className="skeleton--rounded" />
        <Skeleton width={80} height={30} className="skeleton--rounded" />
        <Skeleton width={120} height={30} className="skeleton--rounded" />
      </div>
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="skeleton-card">
          <div className="skeleton-card__row" style={{ gap: 14 }}>
            <Skeleton width={40} height={40} circle />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <Skeleton width="35%" height={13} />
              <Skeleton width="50%" height={10} />
            </div>
            <Skeleton width={60} height={18} className="skeleton--rounded" />
          </div>
          <Skeleton width="80%" height={10} />
          <Skeleton width="60%" height={10} />
          <div className="skeleton-card__row" style={{ gap: 8 }}>
            <Skeleton width={70} height={28} className="skeleton--rounded" />
            <Skeleton width={70} height={28} className="skeleton--rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── OM section skeleton (for partial loading areas) ───────────────────── */
export function OmSectionSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '16px 0' }}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton-card__row" style={{ gap: 10 }}>
          <Skeleton width={28} height={28} circle />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <Skeleton width="50%" height={12} />
            <Skeleton width="35%" height={9} />
          </div>
        </div>
      ))}
    </div>
  );
}
