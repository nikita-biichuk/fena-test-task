import type { AdminCouponSort } from '@fena-test-task/shared';

/** The URL state of the coupons list. */
export const COUPON_LIST = {
  sorts: [
    'createdAt',
    'code',
    'discountPercentage',
    'expiresAt',
  ] as const satisfies readonly AdminCouponSort[],
  defaultSort: 'createdAt',
  defaultDir: 'desc',
  ascendingFirst: ['code', 'expiresAt'],
  filters: ['search', 'status'] as const,
} as const;
