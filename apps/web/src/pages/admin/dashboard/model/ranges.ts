import { DASHBOARD_RANGES, type DashboardRange } from '@fena-test-task/shared';
import { isOneOf } from '@/shared/lib/is-one-of';
import { localDay } from '@/shared/lib/time';

export const DEFAULT_RANGE: DashboardRange = '7d';

export const RANGE_LABELS: Record<DashboardRange, string> = {
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  all: 'All time',
};

export const RANGE_PHRASES: Record<DashboardRange, string> = {
  '7d': 'in the last 7 days',
  '30d': 'in the last 30 days',
  all: 'since the shop opened',
};

export const isRange = isOneOf(DASHBOARD_RANGES);

const DAYS: Record<DashboardRange, number | null> = { '7d': 7, '30d': 30, all: null };
const DAY_MS = 86_400_000;

/**
 * The first day of a window as `YYYY-MM-DD` in the browser's zone, for a list link: the lists read
 * whole days in that zone, so the link may show a few hours the dashboard's rolling window leaves
 * out. `all` has no start.
 */
export function windowStartDay(
  range: DashboardRange,
  now: number = Date.now(),
): string | undefined {
  const days = DAYS[range];
  return days === null ? undefined : localDay(now - days * DAY_MS);
}
