import { Injectable } from '@nestjs/common';
import {
  DELETED_CUSTOMER_NAME,
  normalizeEmail,
  type AdminCustomerErrorCode,
  type AdminCustomerListQuery,
  type Country,
  type Currency,
  type Customer,
  type ListPage,
  type UpdateCustomerRequest,
} from '@fena-test-task/shared';
import { AuditService, changesBetween, type AuditActor } from '../audit';
import {
  DatabaseService,
  isUniqueViolation,
  TransactionRunner,
} from '../../infrastructure/database';
import { ConflictError, NotFoundError } from '../../infrastructure/errors';
import { deletedCustomerEmail } from './domain/deleted-customer';
import { CustomerDeletedError } from './customers.errors';
import { CustomersRepository } from './customers.repository';
import type { CustomerRow } from './customers.schema';

interface CustomerInput {
  name: string;
  email: string;
  deliveryCountry: Country;
  orderCurrency: Currency;
}

export interface CustomerRecord extends Customer {
  createdAt: Date;
  updatedAt: Date;
  suspendedAt: Date | null;
  suspensionReason: string | null;
}

@Injectable()
export class CustomersService {
  constructor(
    private readonly repository: CustomersRepository,
    private readonly database: DatabaseService,
    private readonly transactions: TransactionRunner,
    private readonly audit: AuditService,
  ) {}

  async findByEmail(email: string): Promise<Customer | null> {
    const row = await this.repository.findByEmail(normalizeEmail(email));
    return row ? toCustomer(row) : null;
  }

  async findManyByEmails(emails: readonly string[]): Promise<Customer[]> {
    return (await this.repository.findByEmails([...new Set(emails.map(normalizeEmail))])).map(
      toCustomer,
    );
  }

  async findById(id: string): Promise<Customer | null> {
    const row = await this.repository.findById(id);
    return row ? toCustomer(row) : null;
  }

  async findManyByIds(ids: readonly string[]): Promise<Customer[]> {
    return (await this.repository.findByIds([...new Set(ids)])).map(toCustomer);
  }

  /** Call it in the transaction that marks the order paid. */
  recordCompletedOrder(id: string): Promise<void> {
    return this.repository.incrementCounter(id, 'completedOrdersCount');
  }

  /** Call it in the transaction that expires the order. */
  recordAbandonedOrder(id: string): Promise<void> {
    return this.repository.incrementCounter(id, 'abandonedOrdersCount');
  }

  async listForAdmin(query: AdminCustomerListQuery): Promise<ListPage<CustomerRecord>> {
    const { items, nextCursor, prevCursor } = await this.repository.listForAdmin(query);
    return { items: items.map(toRecord), nextCursor, prevCursor };
  }

  async findRecord(id: string): Promise<CustomerRecord | null> {
    const row = await this.repository.findById(id);
    return row ? toRecord(row) : null;
  }

  /** Locks the customer so no order is placed and no one else edits it. */
  async lockForEdit(id: string): Promise<CustomerRecord> {
    this.assertInTransaction();
    const row = await this.repository.lockForUpdate(id);
    if (!row) throw new NotFoundError('Customer not found.');
    return toRecord(row);
  }

  /** Locks the customer for pricing, waiting out an admin edit. */
  async lockForOrder(id: string): Promise<Customer> {
    this.assertInTransaction();
    const row = await this.repository.lockForOrder(id);
    if (!row) throw new NotFoundError('Customer not found.');
    return toCustomer(row);
  }

  /**
   * Locks the customer like `lockForOrder` and answers it, or null when it is gone. A login that
   * opens a session holds this lock, which an admin's suspension or a deletion waits for.
   */
  async lockForLogin(id: string): Promise<Customer | null> {
    this.assertInTransaction();
    const row = await this.repository.lockForOrder(id);
    return row ? toCustomer(row) : null;
  }

  /** Call under `lockForEdit` after the cross module rules passed. The actor is the admin or the customer. */
  async applyEdit(
    id: string,
    patch: UpdateCustomerRequest,
    actor: AuditActor,
  ): Promise<CustomerRecord> {
    this.assertInTransaction();
    const current = this.requireNotDeleted(await this.requireHeld(id));

    const next = {
      name: patch.name ?? current.name,
      email: patch.email !== undefined ? normalizeEmail(patch.email) : current.email,
      deliveryCountry: patch.deliveryCountry ?? current.deliveryCountry,
      orderCurrency: patch.orderCurrency ?? current.orderCurrency,
    };
    const changes = changesBetween(current, next, [
      'name',
      'email',
      'deliveryCountry',
      'orderCurrency',
    ]);
    if (Object.keys(changes).length === 0) return toRecord(current);

    let updated;
    try {
      updated = await this.repository.updateFields(id, next);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictError('Another customer already has this email.', {
          code: 'CUSTOMER_EMAIL_TAKEN' satisfies AdminCustomerErrorCode,
        });
      }
      throw error;
    }
    if (!updated) throw new NotFoundError('Customer not found.');
    await this.audit.record({
      action: 'customer.updated',
      actor,
      target: { type: 'customer', id },
      metadata: { changes },
    });
    return toRecord(updated);
  }

  /** Ends nothing by itself: the caller revokes the sessions in the same transaction. */
  async suspend(id: string, reason: string, actor: AuditActor): Promise<CustomerRecord> {
    this.assertInTransaction();
    const current = this.requireNotDeleted(await this.requireLocked(id));
    const row = await this.repository.markSuspended(id, reason);
    if (!row) {
      throw new ConflictError('This account is already suspended.', {
        code: 'CUSTOMER_ALREADY_SUSPENDED' satisfies AdminCustomerErrorCode,
      });
    }
    await this.recordStatusChange('customer.suspended', current, row, actor);
    return toRecord(row);
  }

  async unsuspend(id: string, actor: AuditActor): Promise<CustomerRecord> {
    this.assertInTransaction();
    const current = this.requireNotDeleted(await this.requireLocked(id));
    const row = await this.repository.markActive(id);
    if (!row) {
      throw new ConflictError('This account is not suspended.', {
        code: 'CUSTOMER_NOT_SUSPENDED' satisfies AdminCustomerErrorCode,
      });
    }
    await this.recordStatusChange('customer.unsuspended', current, row, actor);
    return toRecord(row);
  }

  /**
   * Call under `lockForEdit`. Replaces the name and email by anonymous values. The audit row holds
   * only the status change: the old values are personal data, and earlier audit rows are append only.
   */
  async markDeleted(id: string, actor: AuditActor): Promise<CustomerRecord> {
    this.assertInTransaction();
    const current = this.requireNotDeleted(await this.requireHeld(id));
    const row = await this.repository.markDeleted(id, {
      name: DELETED_CUSTOMER_NAME,
      email: deletedCustomerEmail(id),
    });
    if (!row) throw new CustomerDeletedError();
    await this.audit.record({
      action: 'customer.deleted',
      actor,
      target: { type: 'customer', id },
      metadata: { changes: { status: { from: current.status, to: 'deleted' } } },
    });
    return toRecord(row);
  }

  private async recordStatusChange(
    action: 'customer.suspended' | 'customer.unsuspended',
    before: CustomerRow,
    after: CustomerRow,
    actor: AuditActor,
  ): Promise<void> {
    await this.audit.record({
      action,
      actor,
      target: { type: 'customer', id: after.id },
      metadata: {
        changes: changesBetween(before, after, ['status', 'suspensionReason']),
      },
    });
  }

  private async requireLocked(id: string): Promise<CustomerRow> {
    const row = await this.repository.lockForUpdate(id);
    if (!row) throw new NotFoundError('Customer not found.');
    return row;
  }

  // The caller holds `lockForEdit`, so a plain read is the locked row.
  private async requireHeld(id: string): Promise<CustomerRow> {
    const row = await this.repository.findById(id);
    if (!row) throw new NotFoundError('Customer not found.');
    return row;
  }

  private requireNotDeleted(row: CustomerRow): CustomerRow {
    if (row.status === 'deleted') throw new CustomerDeletedError();
    return row;
  }

  private assertInTransaction(): void {
    if (!this.database.inTransaction) {
      throw new Error('A customer can only be locked or edited inside a transaction.');
    }
  }

  async upsertByEmail(input: CustomerInput): Promise<Customer> {
    const row = await this.repository.upsertByEmail({
      ...input,
      email: normalizeEmail(input.email),
    });
    return toCustomer(row);
  }
}

function toRecord(row: CustomerRow): CustomerRecord {
  return {
    ...toCustomer(row),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    suspendedAt: row.suspendedAt,
    suspensionReason: row.suspensionReason,
  };
}

function toCustomer(row: CustomerRow): Customer {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    status: row.status,
    deliveryCountry: row.deliveryCountry as Country,
    orderCurrency: row.orderCurrency as Currency,
    completedOrdersCount: row.completedOrdersCount,
    abandonedOrdersCount: row.abandonedOrdersCount,
  };
}
