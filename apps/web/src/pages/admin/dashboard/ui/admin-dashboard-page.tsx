import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import type { DashboardRange } from '@fena-test-task/shared';
import { AdminPageHeader } from '@/widgets/admin-layout';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { dashboardQueries } from '../api/dashboard-queries';
import { DEFAULT_RANGE, isRange } from '../model/ranges';
import { DashboardFigures } from './dashboard-figures';
import { DashboardSkeleton } from './dashboard-skeleton';
import { RangePicker } from './range-picker';
import { RevenueSection } from './revenue-section';
import { ShortcutsSection } from './shortcuts-section';

/** `/admin`: every number is worked out by the server over the window, which is kept in the URL. */
export function AdminDashboardPage() {
  const [params, setParams] = useSearchParams();
  const rawRange = params.get('range');
  const range: DashboardRange = isRange(rawRange) ? rawRange : DEFAULT_RANGE;
  const dashboard = useQuery(dashboardQueries.get(range));
  const data = dashboard.data;

  return (
    <div className="flex flex-col gap-6">
      <AdminPageHeader
        title="Dashboard"
        description="How the shop is doing. Pick a window; every figure below follows it."
        actions={
          <RangePicker
            range={range}
            onChange={(value) => setParams(value === DEFAULT_RANGE ? {} : { range: value })}
          />
        }
      />

      {dashboard.isPending ? <DashboardSkeleton /> : null}

      {dashboard.isError && !data ? (
        <LoadErrorAlert
          text="We could not load the dashboard."
          error={dashboard.error}
          onRetry={dashboard.refetch}
        />
      ) : null}

      {data ? (
        <div className="flex flex-col gap-6" aria-busy={dashboard.isPlaceholderData}>
          <DashboardFigures data={data} range={range} />
          <RevenueSection revenue={data.revenue} range={range} />
          <ShortcutsSection />
        </div>
      ) : null}
    </div>
  );
}
