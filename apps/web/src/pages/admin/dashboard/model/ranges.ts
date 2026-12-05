import { DASHBOARD_RANGES, type DashboardRange } from '@fena-test-task/shared';
import { isOneOf } from '@/shared/lib/is-one-of';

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
