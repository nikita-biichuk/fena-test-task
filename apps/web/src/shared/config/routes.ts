import { LOGIN_VERIFY_PATHS } from '@fena-test-task/shared';

/** Absolute route paths used by the route table and by links. */
export const routePaths = {
  storefront: '/',
  login: '/login',
  loginVerify: LOGIN_VERIFY_PATHS.customer,
  account: '/account',
  accountInfo: '/account/info',
  admin: '/admin',
  adminLogin: '/admin/login',
  adminLoginVerify: LOGIN_VERIFY_PATHS.admin,
} as const;
