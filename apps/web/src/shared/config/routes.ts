import { LOGIN_VERIFY_PATHS } from '@fena-test-task/shared';

/** Absolute route paths used by the route table and by links. */
export const routePaths = {
  storefront: '/',
  cart: '/cart',
  checkout: '/checkout',
  order: '/orders/:orderId',
  login: '/login',
  loginVerify: LOGIN_VERIFY_PATHS.customer,
  account: '/account',
  accountInfo: '/account/info',
  accountOrders: '/account/orders',
  accountPayments: '/account/payments',
  accountRefunds: '/account/refunds',
  admin: '/admin',
  adminRefunds: '/admin/refunds',
  adminOrders: '/admin/orders',
  adminOrder: '/admin/orders/:orderId',
  adminTransactions: '/admin/transactions',
  adminEmails: '/admin/emails',
  adminSettings: '/admin/settings',
  adminTemplates: '/admin/templates',
  adminCustomers: '/admin/customers',
  adminProducts: '/admin/products',
  adminCoupons: '/admin/coupons',
  adminCoupon: '/admin/coupons/:couponId',
  adminAudit: '/admin/audit',
  adminLogin: '/admin/login',
  adminLoginVerify: LOGIN_VERIFY_PATHS.admin,
} as const;

/** Path of one order's page. A guest's private token goes in the fragment, never the query. */
export function orderPath(orderId: string, token?: string): string {
  return `/orders/${orderId}${token ? `#token=${encodeURIComponent(token)}` : ''}`;
}

/** Path of one order's page in the admin area. */
export function adminOrderPath(orderId: string): string {
  return `/admin/orders/${orderId}`;
}

/** Path of one coupon's page in the admin area. */
export function adminCouponPath(couponId: string): string {
  return `/admin/coupons/${couponId}`;
}
