import type {
  AdminAuditEntry,
  AdminCoupon,
  AdminCustomer,
  AdminOrderListItem,
  AdminProduct,
} from '@fena-test-task/shared';

const at = '2026-12-04T10:00:00.000Z';

export const orderRow = (overrides: Partial<AdminOrderListItem> = {}): AdminOrderListItem => ({
  id: '3f2a9c1b-aaaa-4bbb-8ccc-111122223333',
  customerId: 'c1',
  customerEmail: 'grace@example.com',
  status: 'paid',
  currency: 'GBP',
  totalMinor: 30960,
  itemCount: 2,
  createdAt: at,
  paidAt: at,
  ...overrides,
});

export const customerRow = (overrides: Partial<AdminCustomer> = {}): AdminCustomer => ({
  id: 'c1',
  name: 'Grace Thompson',
  email: 'grace@example.com',
  status: 'active',
  suspensionReason: null,
  suspendedAt: null,
  deliveryCountry: 'GB',
  orderCurrency: 'GBP',
  completedOrdersCount: 3,
  abandonedOrdersCount: 1,
  hasPendingOrder: false,
  createdAt: at,
  updatedAt: at,
  ...overrides,
});

export const productRow = (overrides: Partial<AdminProduct> = {}): AdminProduct => ({
  id: 'pr1',
  name: 'Oak Coffee Table',
  shortDescription: 'Solid oak.',
  category: 'furniture',
  icon: null,
  priceList: { gbpMinor: 21000, eurMinor: 24000 },
  inStock: 25,
  allowSellingWhenOutOfStock: false,
  heldByPendingOrders: 3,
  updatedAt: at,
  ...overrides,
});

export const couponRow = (overrides: Partial<AdminCoupon> = {}): AdminCoupon => ({
  id: 'cp1',
  code: 'WELCOME10',
  discountPercentage: 10,
  category: null,
  expiresAt: null,
  expired: false,
  maxRedemptions: 5,
  assignedCount: 2,
  redemptions: { reserved: 1, consumed: 2, released: 0 },
  createdAt: at,
  ...overrides,
});

export const auditRow = (overrides: Partial<AdminAuditEntry> = {}): AdminAuditEntry => ({
  id: 1,
  occurredAt: at,
  category: 'system',
  action: 'system.setting_updated',
  outcome: 'success',
  actor: { type: 'admin', id: 'a1', label: 'Seed Admin (seed-admin@example.com)' },
  target: { type: 'setting', id: 'refundWindowDays' },
  requestId: 'req-12345678',
  metadata: { changes: { refundWindowDays: { from: 30, to: 14 } }, ip: '127.0.0.1' },
  ...overrides,
});
