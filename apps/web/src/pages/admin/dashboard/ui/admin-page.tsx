import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import type { DashboardRange } from '@fena-test-task/shared';
import { AdminPageHeader } from '@/widgets/admin-layout';
import { LoadErrorAlert } from '@/shared/ui/load-error-alert';
import { Skeleton } from '@/shared/ui/skeleton';
import { dashboardQueries } from '../api/dashboard-queries';
import { DEFAULT_RANGE, isRange } from '../model/ranges';
import { DashboardFigures } from './dashboard-figures';
import { RangePicker } from './range-picker';
import { RevenueSection } from './revenue-section';
import { ShortcutsSection } from './shortcuts-section';

/**
 * `/admin`: how the shop is doing, for the last 7 days, the last 30 days or all time (kept in the
 * URL). Every number is worked out by the server over the window.
 */
export function AdminPage() {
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

      {dashboard.isPending ? (
        <div
          aria-busy="true"
          aria-label="Loading the dashboard"
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-32 rounded-xl" />
          ))}
        </div>
      ) : null}

      {dashboard.isError && !data ? (
        <LoadErrorAlert
          text="We could not load the dashboard."
          error={dashboard.error}
          onRetry={dashboard.refetch}
        />
      ) : null}

      {data ? (
        <div className="flex flex-col gap-6" aria-busy={dashboard.isPlaceholderData}>
          <DashboardFigures data={data} />
          <RevenueSection revenue={data.revenue} range={range} />
          <ShortcutsSection />
        </div>
      ) : null}
    </div>
  );
}
