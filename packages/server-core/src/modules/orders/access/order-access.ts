import { timingSafeEqual } from 'node:crypto';
import { assertOwnedBy, hashSecret, type Principal } from '../../auth';
import { NotFoundError } from '../../../infrastructure/errors';
import type { OrderRow } from '../orders.schema';

/** True when `token` hashes to `storedHash`, compared in constant time. */
export function tokenMatches(token: string, storedHash: string): boolean {
  const given = Buffer.from(hashSecret(token), 'hex');
  const stored = Buffer.from(storedHash, 'hex');
  return given.length === stored.length && timingSafeEqual(given, stored);
}

/** What the viewer of an order brings: a session, a private token, or both. */
export interface OrderViewer {
  principal: Principal | undefined;
  token: string | undefined;
}

/**
 * The one rule for who may use an order: its owner (a customer session) or the holder of its
 * private token. Anyone else, or a wrong token, gets 404, so an order's existence is never
 * revealed. Reading, paying, the timeline and reorder all go through it.
 */
export function assertViewable(order: OrderRow | undefined, viewer: OrderViewer): OrderRow {
  if (!order) throw new NotFoundError('Order not found.');
  const tokenOk = viewer.token ? tokenMatches(viewer.token, order.accessTokenHash) : false;
  if (tokenOk) return order;
  if (!viewer.principal) throw new NotFoundError('Order not found.');
  return assertOwnedBy(order, viewer.principal, 'Order not found.');
}
