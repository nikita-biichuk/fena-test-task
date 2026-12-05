import { DASHBOARD_RANGES, type DashboardRange } from '@fena-test-task/shared';
import { isOneOf } from '@/shared/lib/is-one-of';

/** The window the dashboard opens with. It is left out of the URL. */
export const DEFAULT_RANGE: DashboardRange = '7d';

/** The text of each window's button. */
export const RANGE_LABELS: Record<DashboardRange, string> = {
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  all: 'All time',
};

/** Each window as it reads in a sentence. */
export const RANGE_PHRASES: Record<DashboardRange, string> = {
  '7d': 'in the last 7 days',
  '30d': 'in the last 30 days',
  all: 'since the shop opened',
};

/** True when a URL value names a window. */
export const isRange = isOneOf(DASHBOARD_RANGES);
