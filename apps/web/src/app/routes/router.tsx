import type { QueryClient } from '@tanstack/react-query';
import { createBrowserRouter, createMemoryRouter, Navigate, type RouteObject } from 'react-router';
import { AccountInfoPage } from '@/pages/account';
import { AdminPage } from '@/pages/admin';
import { AdminRefundsPage } from '@/pages/admin-refunds';
import { CartPage } from '@/pages/cart';
import { CheckoutPage } from '@/pages/checkout';
import { LoginPage, LoginVerifyPage } from '@/pages/login';
import { MyOrdersPage } from '@/pages/my-orders';
import { MyPaymentsPage } from '@/pages/my-payments';
import { MyRefundsPage } from '@/pages/my-refunds';
import { NotFoundPage } from '@/pages/not-found';
import { OrderDetailPage } from '@/pages/order-detail';
import { ProductsPage } from '@/pages/products';
import { routePaths } from '@/shared/config';
import { AdminLayout } from '@/widgets/admin-layout';
import { StorefrontLayout } from '@/widgets/storefront-layout';
import { requireSession } from './require-session';

function createRoutes(queryClient: QueryClient): RouteObject[] {
  return [
    // Login pages stand alone: no shop header, no admin sidebar.
    { path: routePaths.login, element: <LoginPage kind="customer" /> },
    { path: routePaths.loginVerify, element: <LoginVerifyPage kind="customer" /> },
    { path: routePaths.adminLogin, element: <LoginPage kind="admin" /> },
    { path: routePaths.adminLoginVerify, element: <LoginVerifyPage kind="admin" /> },
    {
      element: <StorefrontLayout />,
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
      children: [
        { index: true, element: <AdminPage /> },
        { path: 'refunds', element: <AdminRefundsPage /> },
        { path: '*', element: <NotFoundPage /> },
      ],
    },
  ];
}

export const createAppRouter = (queryClient: QueryClient) =>
  createBrowserRouter(createRoutes(queryClient));

export const createTestRouter = (queryClient: QueryClient, initialEntries: string[]) =>
  createMemoryRouter(createRoutes(queryClient), { initialEntries });
