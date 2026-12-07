import type { QueryClient } from '@tanstack/react-query';
import { createBrowserRouter, createMemoryRouter, Navigate, type RouteObject } from 'react-router';
import { MyOrdersPage } from '@/pages/account/orders';
import { OverviewPage } from '@/pages/account/overview';
import { MyPaymentsPage } from '@/pages/account/payments';
import { MyRefundsPage } from '@/pages/account/refunds';
import { SettingsPage } from '@/pages/account/settings';
import { LoginPage } from '@/pages/auth/login';
import { LoginVerifyPage } from '@/pages/auth/login-verify';
import { NotFoundPage } from '@/pages/not-found';
import { CartPage } from '@/pages/shop/cart';
import { CheckoutPage } from '@/pages/shop/checkout';
import { OrderDetailPage } from '@/pages/shop/order-detail';
import { ProductsPage } from '@/pages/shop/products';
import { routePaths } from '@/shared/config';
import { AccountLayout } from '@/widgets/account-layout';
import { StorefrontLayout } from '@/widgets/storefront-layout';
import { requireSession } from './require-session';
import { AreaErrorBoundary, RootErrorBoundary } from './route-error';
import { AdminRouteFallback, StorefrontRouteFallback } from './route-fallback';

// The admin is staff only: loading it on demand keeps it out of the shop's first download.
const admin = {
  layout: () => import('@/widgets/admin-layout').then((m) => ({ Component: m.AdminLayout })),
  dashboard: () =>
    import('@/pages/admin/dashboard').then((m) => ({ Component: m.AdminDashboardPage })),
  orders: () => import('@/pages/admin/orders').then((m) => ({ Component: m.AdminOrdersPage })),
  orderDetail: () =>
    import('@/pages/admin/order-detail').then((m) => ({ Component: m.AdminOrderDetailPage })),
  transactions: () =>
    import('@/pages/admin/transactions').then((m) => ({ Component: m.AdminTransactionsPage })),
  refunds: () => import('@/pages/admin/refunds').then((m) => ({ Component: m.AdminRefundsPage })),
  customers: () =>
    import('@/pages/admin/customers').then((m) => ({ Component: m.AdminCustomersPage })),
  products: () =>
    import('@/pages/admin/products').then((m) => ({ Component: m.AdminProductsPage })),
  coupons: () => import('@/pages/admin/coupons').then((m) => ({ Component: m.AdminCouponsPage })),
  couponDetail: () =>
    import('@/pages/admin/coupons').then((m) => ({ Component: m.AdminCouponDetailPage })),
  tickets: () => import('@/pages/admin/tickets').then((m) => ({ Component: m.AdminTicketsPage })),
  ticketDetail: () =>
    import('@/pages/admin/ticket-detail').then((m) => ({ Component: m.AdminTicketDetailPage })),
  emails: () => import('@/pages/admin/emails').then((m) => ({ Component: m.AdminEmailsPage })),
  audit: () => import('@/pages/admin/audit').then((m) => ({ Component: m.AdminAuditPage })),
  settings: () =>
    import('@/pages/admin/settings').then((m) => ({ Component: m.AdminSettingsPage })),
  templates: () =>
    import('@/pages/admin/templates').then((m) => ({ Component: m.AdminTemplatesPage })),
};

function createRoutes(queryClient: QueryClient): RouteObject[] {
  return [
    {
      // Whatever the areas below do not catch lands here, so the app never shows the router's own page.
      ErrorBoundary: RootErrorBoundary,
      children: [
        { path: routePaths.login, element: <LoginPage kind="customer" /> },
        { path: routePaths.loginVerify, element: <LoginVerifyPage kind="customer" /> },
        { path: routePaths.adminLogin, element: <LoginPage kind="admin" /> },
        { path: routePaths.adminLoginVerify, element: <LoginVerifyPage kind="admin" /> },
        {
          element: <StorefrontLayout />,
          // Only the account pages hold it (their loader checks the session); the shop has no loader.
          HydrateFallback: StorefrontRouteFallback,
          children: [
            {
              // Below the layout, so the header stays when a page breaks.
              ErrorBoundary: AreaErrorBoundary,
              children: [
                { index: true, element: <ProductsPage /> },
                { path: routePaths.cart, element: <CartPage /> },
                { path: routePaths.checkout, element: <CheckoutPage /> },
                { path: routePaths.order, element: <OrderDetailPage /> },
                {
                  path: routePaths.account,
                  loader: requireSession(queryClient, 'customer'),
                  element: <AccountLayout />,
                  ErrorBoundary: AreaErrorBoundary,
                  children: [
                    {
                      // Below the layout, so the account nav stays when a page breaks.
                      ErrorBoundary: AreaErrorBoundary,
                      children: [
                        { index: true, element: <OverviewPage /> },
                        // Keeps saved links to /account/info working.
                        {
                          path: 'info',
                          element: <Navigate to={routePaths.accountSettings} replace />,
                        },
                        { path: 'settings', element: <SettingsPage /> },
                        { path: 'orders', element: <MyOrdersPage /> },
                        { path: 'payments', element: <MyPaymentsPage /> },
                        { path: 'refunds', element: <MyRefundsPage /> },
                        { path: '*', element: <NotFoundPage /> },
                      ],
                    },
                  ],
                },
                { path: '*', element: <NotFoundPage /> },
              ],
            },
          ],
        },
        {
          path: routePaths.admin,
          loader: requireSession(queryClient, 'admin'),
          lazy: admin.layout,
          HydrateFallback: AdminRouteFallback,
          children: [
            {
              ErrorBoundary: AreaErrorBoundary,
              children: [
                { index: true, lazy: admin.dashboard },
                { path: 'orders', lazy: admin.orders },
                { path: 'orders/:orderId', lazy: admin.orderDetail },
                { path: 'transactions', lazy: admin.transactions },
                { path: 'refunds', lazy: admin.refunds },
                { path: 'customers', lazy: admin.customers },
                { path: 'products', lazy: admin.products },
                { path: 'coupons', lazy: admin.coupons },
                { path: 'coupons/:couponId', lazy: admin.couponDetail },
                { path: 'tickets', lazy: admin.tickets },
                { path: 'tickets/:ticketId', lazy: admin.ticketDetail },
                { path: 'emails', lazy: admin.emails },
                { path: 'audit', lazy: admin.audit },
                { path: 'settings', lazy: admin.settings },
                { path: 'templates', lazy: admin.templates },
                { path: '*', element: <NotFoundPage /> },
              ],
            },
          ],
        },
      ],
    },
  ];
}

export const createAppRouter = (queryClient: QueryClient) =>
  createBrowserRouter(createRoutes(queryClient));

export const createTestRouter = (queryClient: QueryClient, initialEntries: string[]) =>
  createMemoryRouter(createRoutes(queryClient), { initialEntries });
