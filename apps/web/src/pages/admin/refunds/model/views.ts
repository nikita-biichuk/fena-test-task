import {
  ADMIN_FILTER_LABELS,
  ADMIN_REFUND_FILTERS,
  type AdminRefundFilter,
} from '@/entities/refund';
import { isOneOf } from '@/shared/lib/is-one-of';

/** The queue's buttons: the server's filters, and every refund whatever its status. */
export const REFUND_VIEWS = [...ADMIN_REFUND_FILTERS, 'all'] as const;

export type RefundView = (typeof REFUND_VIEWS)[number];

export const REFUND_VIEW_LABELS: Record<RefundView, string> = {
  ...ADMIN_FILTER_LABELS,
  all: 'All',
};

export const isRefundView = isOneOf(REFUND_VIEWS);

/** What a list with no `status` in its URL shows: the open queue, or all of one order's or customer's refunds. */
export function defaultRefundView(hasIdFilter: boolean): RefundView {
  return hasIdFilter ? 'all' : 'open';
}

/** The server filter of a view; `all` is no filter. */
export function serverFilterOf(view: RefundView): AdminRefundFilter | undefined {
  return view === 'all' ? undefined : view;
}
