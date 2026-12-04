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
  adminLogin: '/admin/login',
  adminLoginVerify: LOGIN_VERIFY_PATHS.admin,
} as const;

/** Path of one order's page. A guest's private token goes in the fragment, never the query. */
export function orderPath(orderId: string, token?: string): string {
  return `/orders/${orderId}${token ? `#token=${encodeURIComponent(token)}` : ''}`;
}
