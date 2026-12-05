import { Injectable } from '@nestjs/common';
import {
  isUuid,
  type AdminAuditEntry,
  type AdminAuditListQuery,
  type AdminAuditListResponse,
  pageOf,
} from '@fena-test-task/shared';
import { AdminAccountsService } from '../../admin-accounts';
import { AuditService, type AuditRecord } from '../../audit';
import { CustomersService } from '../../customers';

/**
 * Reads the audit log for admins. Rows come from `AuditService`; this adds a readable label to
 * each actor (an admin's or customer's name and email, "System" or "Visitor"), looked up in two
 * batched queries per page.
 */
@Injectable()
export class AdminAuditService {
  constructor(
    private readonly audit: AuditService,
    private readonly admins: AdminAccountsService,
    private readonly customers: CustomersService,
  ) {}

  /** One page of the audit log, filtered by category, action, outcome, actor, target and day. */
  async list(query: AdminAuditListQuery): Promise<AdminAuditListResponse> {
    const { records, total } = await this.audit.list(query);
    return {
      entries: await this.toEntries(records),
      ...pageOf(query, total),
    };
  }

  /** Every audit row about one order, oldest first: the full timeline an admin sees. */
  async forOrder(orderId: string): Promise<AdminAuditEntry[]> {
    return this.toEntries(await this.audit.listForTarget({ type: 'order', id: orderId }));
  }

  private async toEntries(records: AuditRecord[]): Promise<AdminAuditEntry[]> {
    const actorIds = (type: 'admin' | 'customer') => [
      ...new Set(
        records
          .filter((record) => record.actor.type === type && record.actor.id !== undefined)
          // A test or script may use an actor ID that is no UUID: it has no row to look up.
          .map((record) => record.actor.id as string)
          .filter(isUuid),
      ),
    ];
    const [admins, customers] = await Promise.all([
      this.admins.findManyByIds(actorIds('admin')),
      this.customers.findManyByIds(actorIds('customer')),
    ]);
    const adminLabels = new Map(
      admins.map((admin) => [admin.id, `${admin.name} (${admin.email})`]),
    );
    const customerLabels = new Map(
      customers.map((customer) => [customer.id, `${customer.name} (${customer.email})`]),
    );

    return records.map((record) => {
      const id = record.actor.id ?? null;
      const label =
        record.actor.type === 'system'
          ? 'System'
          : record.actor.type === 'anonymous'
            ? 'Visitor'
            : ((record.actor.type === 'admin' ? adminLabels : customerLabels).get(id ?? '') ??
              null);
      return {
        id: record.id,
        occurredAt: record.occurredAt.toISOString(),
        category: record.category,
        action: record.action,
        outcome: record.outcome,
        actor: { type: record.actor.type, id, label },
        target: record.target,
        requestId: record.requestId,
        metadata: record.metadata,
      };
    });
  }
}
