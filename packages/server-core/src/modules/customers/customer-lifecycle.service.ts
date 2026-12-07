import { Injectable } from '@nestjs/common';
import {
  DELETED_CUSTOMER_NAME,
  deletedCustomerEmail,
  normalizeEmail,
  type AdminCustomerErrorCode,
  type UpdateCustomerRequest,
} from '@fena-test-task/shared';
import { AuditService, changesBetween, type AuditActor } from '../audit';
import { DatabaseService, isUniqueViolation } from '../../infrastructure/database';
import { ConflictError, NotFoundError } from '../../infrastructure/errors';
import { toRecord, type CustomerRecord } from './customer-records';
import { CustomerDeletedError } from './customers.errors';
import { CustomersRepository } from './customers.repository';
import type { CustomerRow } from './customers.schema';

/** Edits, suspends and anonymises a customer; every method runs inside the caller's transaction, under the customer lock. */
@Injectable()
export class CustomerLifecycleService {
  constructor(
    private readonly repository: CustomersRepository,
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
  ) {}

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
   * only the status change: the old values are personal data (the deletion blanks the earlier rows).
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
      throw new Error('A customer can only be edited inside a transaction.');
    }
  }
}
