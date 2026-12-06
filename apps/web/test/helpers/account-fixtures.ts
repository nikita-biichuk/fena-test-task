import type { AccountOverview, AccountProfile } from '@fena-test-task/shared';
import { ok, type FakeResponse } from './api';

/** The Settings answer of the seed customer in Great Britain. */
export const PROFILE: AccountProfile = {
  name: 'Grace Thompson',
  email: 'seed-customer-gb@example.com',
  deliveryCountry: 'GB',
  orderCurrency: 'GBP',
};

/** `GET /account` with this profile. */
export const profileRoute = (profile: AccountProfile = PROFILE): FakeResponse =>
  ok({ account: profile });

/** The Overview of a customer with no orders, unless overridden. */
export const overviewOf = (overrides: Partial<AccountOverview> = {}): AccountOverview => ({
  name: 'Grace Thompson',
  paidOrdersCount: 0,
  spent: [],
  openRefundsCount: 0,
  pendingOrders: [],
  latestOrders: [],
  serverTime: new Date().toISOString(),
  ...overrides,
});

/** One of the latest orders. */
export const latestOrder = (
  id: string,
  status: 'pending' | 'paid' | 'expired' | 'refunded',
  totalMinor: number,
  currency: 'GBP' | 'EUR' = 'GBP',
): AccountOverview['latestOrders'][number] => ({
  id,
  status,
  currency,
  totalMinor,
  itemCount: 2,
  createdAt: '2026-12-04T10:00:00.000Z',
  expiresAt: '2026-12-04T10:10:00.000Z',
});
