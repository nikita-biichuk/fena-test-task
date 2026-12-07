import { LOGIN_VERIFY_PATHS } from '@fena-test-task/shared';

export const routePaths = {
  storefront: '/',
  cart: '/cart',
  checkout: '/checkout',
  order: '/orders/:orderId',
  login: '/login',
  loginVerify: LOGIN_VERIFY_PATHS.customer,
  account: '/account',
  accountSettings: '/account/settings',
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
  adminTickets: '/admin/tickets',
  adminTicket: '/admin/tickets/:ticketId',
  adminAudit: '/admin/audit',
  adminLogin: '/admin/login',
  adminLoginVerify: LOGIN_VERIFY_PATHS.admin,
} as const;

/** Whether a path is the admin area or under it. */
export function isAdminPath(pathname: string): boolean {
  return pathname === routePaths.admin || pathname.startsWith(`${routePaths.admin}/`);
}

/** A guest's private token goes in the fragment, never the query. */
export function orderPath(orderId: string, token?: string): string {
  return `/orders/${orderId}${token ? `#token=${encodeURIComponent(token)}` : ''}`;
}

export function adminOrderPath(orderId: string): string {
  return `/admin/orders/${orderId}`;
}

export function adminCouponPath(couponId: string): string {
  return `/admin/coupons/${couponId}`;
}

export function adminTicketPath(ticketId: string): string {
  return `/admin/tickets/${ticketId}`;
}
