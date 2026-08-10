import PageShell from '../../components/layout/PageShell';
import SupportAnalytics from '../support/SupportAnalytics';
import '../support/SupportDashboard.css';

/**
 * Executive view of support health.
 *
 * Deliberately the analytics component and nothing else. The CEO gets the
 * rollup without the queue: no ticket list, no transcripts, no visibility into
 * what any one person asked support about. The endpoint behind it returns
 * aggregates only, so that boundary holds on the server too rather than being
 * a matter of which component was rendered.
 */
export default function CeoSupport() {
  return (
    <PageShell title="Support" parent="Overview">
      <div className="p6-page p6-page--wide">
        <SupportAnalytics />
      </div>
    </PageShell>
  );
}
