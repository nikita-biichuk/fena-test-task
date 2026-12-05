import type { QueryClient } from '@tanstack/react-query';
import { createBrowserRouter, createMemoryRouter, Navigate, type RouteObject } from 'react-router';
import { AccountInfoPage } from '@/pages/account/info';
import { MyOrdersPage } from '@/pages/account/orders';
import { MyPaymentsPage } from '@/pages/account/payments';
import { MyRefundsPage } from '@/pages/account/refunds';
import { AdminAuditPage } from '@/pages/admin/audit';
import { AdminCouponDetailPage, AdminCouponsPage } from '@/pages/admin/coupons';
import { AdminCustomersPage } from '@/pages/admin/customers';
import { AdminPage } from '@/pages/admin/dashboard';
import { AdminEmailsPage } from '@/pages/admin/emails';
import { AdminOrderDetailPage } from '@/pages/admin/order-detail';
import { AdminOrdersPage } from '@/pages/admin/orders';
import { AdminProductsPage } from '@/pages/admin/products';
import { AdminRefundsPage } from '@/pages/admin/refunds';
import { AdminSettingsPage } from '@/pages/admin/settings';
import { AdminTemplatesPage } from '@/pages/admin/templates';
import { AdminTransactionsPage } from '@/pages/admin/transactions';
import { LoginPage } from '@/pages/auth/login';
import { LoginVerifyPage } from '@/pages/auth/login-verify';
import { NotFoundPage } from '@/pages/not-found';
import { CartPage } from '@/pages/shop/cart';
import { CheckoutPage } from '@/pages/shop/checkout';
import { OrderDetailPage } from '@/pages/shop/order-detail';
import { ProductsPage } from '@/pages/shop/products';
import { routePaths } from '@/shared/config';
import { AdminLayout } from '@/widgets/admin-layout';
import { StorefrontLayout } from '@/widgets/storefront-layout';
import { requireSession } from './require-session';
import { RouteFallback } from './route-fallback';

function createRoutes(queryClient: QueryClient): RouteObject[] {
  return [
    // Login pages stand alone: no shop header, no admin sidebar.
    { path: routePaths.login, element: <LoginPage kind="customer" /> },
    { path: routePaths.loginVerify, element: <LoginVerifyPage kind="customer" /> },
    { path: routePaths.adminLogin, element: <LoginPage kind="admin" /> },
    { path: routePaths.adminLoginVerify, element: <LoginVerifyPage kind="admin" /> },
    {
      element: <StorefrontLayout />,
      HydrateFallback: RouteFallback,
      children: [
        { index: true, element: <ProductsPage /> },
        { path: routePaths.cart, element: <CartPage /> },
        { path: routePaths.checkout, element: <CheckoutPage /> },
        { path: routePaths.order, element: <OrderDetailPage /> },
        {
          path: routePaths.account,
          loader: requireSession(queryClient, 'customer'),
          children: [
            { index: true, element: <Navigate to={routePaths.accountInfo} replace /> },
            { path: 'info', element: <AccountInfoPage /> },
            { path: 'orders', element: <MyOrdersPage /> },
            { path: 'payments', element: <MyPaymentsPage /> },
            { path: 'refunds', element: <MyRefundsPage /> },
            { path: '*', element: <NotFoundPage /> },
          ],
        },
        { path: '*', element: <NotFoundPage /> },
      ],
    },
    {
      path: routePaths.admin,
      loader: requireSession(queryClient, 'admin'),
      element: <AdminLayout />,
      HydrateFallback: RouteFallback,
      children: [
        { index: true, element: <AdminPage /> },
        { path: 'orders', element: <AdminOrdersPage /> },
        { path: 'orders/:orderId', element: <AdminOrderDetailPage /> },
        { path: 'transactions', element: <AdminTransactionsPage /> },
        { path: 'refunds', element: <AdminRefundsPage /> },
        { path: 'customers', element: <AdminCustomersPage /> },
        { path: 'products', element: <AdminProductsPage /> },
        { path: 'coupons', element: <AdminCouponsPage /> },
        { path: 'coupons/:couponId', element: <AdminCouponDetailPage /> },
        { path: 'emails', element: <AdminEmailsPage /> },
        { path: 'audit', element: <AdminAuditPage /> },
        { path: 'settings', element: <AdminSettingsPage /> },
        { path: 'templates', element: <AdminTemplatesPage /> },
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ];
}

export const createAppRouter = (queryClient: QueryClient) =>
  createBrowserRouter(createRoutes(queryClient));

export const createTestRouter = (queryClient: QueryClient, initialEntries: string[]) =>
  createMemoryRouter(createRoutes(queryClient), { initialEntries });
