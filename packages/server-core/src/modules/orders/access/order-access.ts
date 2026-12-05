import { timingSafeEqual } from 'node:crypto';
import { assertOwnedBy, hashSecret, type Principal } from '../../auth';
import { NotFoundError } from '../../../infrastructure/errors';
import type { OrderRow } from '../orders.schema';

/** Compared in constant time. */
export function tokenMatches(token: string, storedHash: string): boolean {
  const given = Buffer.from(hashSecret(token), 'hex');
  const stored = Buffer.from(storedHash, 'hex');
  return given.length === stored.length && timingSafeEqual(given, stored);
}

export interface OrderViewer {
  principal: Principal | undefined;
  token: string | undefined;
}

/** Anyone else, or a wrong token, gets 404, so an order's existence is never revealed. */
export function assertViewable(order: OrderRow | undefined, viewer: OrderViewer): OrderRow {
  if (!order) throw new NotFoundError('Order not found.');
  const tokenOk = viewer.token ? tokenMatches(viewer.token, order.accessTokenHash) : false;
  if (tokenOk) return order;
  if (!viewer.principal) throw new NotFoundError('Order not found.');
  return assertOwnedBy(order, viewer.principal, 'Order not found.');
}
