import { createBrowserRouter, createMemoryRouter, type RouteObject } from 'react-router';
import { AdminPage } from '@/pages/admin';
import { NotFoundPage } from '@/pages/not-found';
import { StorefrontPage } from '@/pages/storefront';
import { routePaths } from '@/shared/config';
import { AdminLayout } from '@/widgets/admin-layout';
import { StorefrontLayout } from '@/widgets/storefront-layout';

const routes: RouteObject[] = [
  {
    element: <StorefrontLayout />,
    children: [
      { index: true, element: <StorefrontPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
  {
    path: routePaths.admin,
    element: <AdminLayout />,
    children: [
      { index: true, element: <AdminPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export const createAppRouter = () => createBrowserRouter(routes);

export const createTestRouter = (initialEntries: string[]) =>
  createMemoryRouter(routes, { initialEntries });
