import { Injectable } from '@nestjs/common';
import { and, asc, count, eq, getTableColumns, or, sql, type SQL } from 'drizzle-orm';
import {
  DELETED_ACCOUNT_TEXT_REMOVED,
  type AdminTicketListQuery,
  type ListPage,
} from '@fena-test-task/shared';
import {
  DatabaseService,
  keysetPage,
  olderThanDays,
  type KeysetColumn,
} from '../../infrastructure/database';
import { supportTickets, type SupportTicketRow } from './tickets.schema';

const TICKET_ID: KeysetColumn = { expression: supportTickets.id, type: 'uuid' };
const TICKET_CREATED: KeysetColumn = { expression: supportTickets.createdAt, type: 'timestamptz' };

interface NewTicket {
  email: string;
  customerId: string | null;
  orderId: string | null;
  subject: string;
  message: string;
}

type TicketPatch = {
  [K in keyof typeof supportTickets.$inferInsert]?: (typeof supportTickets.$inferInsert)[K] | SQL;
};

/** Ticket queries; every status change is a guarded update, so two admins cannot both win. */
@Injectable()
export class TicketsRepository {
  constructor(private readonly database: DatabaseService) {}

  async insert(values: NewTicket): Promise<SupportTicketRow> {
    const [row] = await this.database.db.insert(supportTickets).values(values).returning();
    return row as SupportTicketRow;
  }

  async findById(id: string): Promise<SupportTicketRow | undefined> {
    const [row] = await this.database.db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.id, id));
    return row;
  }

  /** Serialises the confirmation cap of one address until the transaction ends. */
  async lockAddress(email: string): Promise<void> {
    await this.database.db.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${email}, 0))`,
    );
  }

  async countOpen(): Promise<number> {
    const [row] = await this.database.db
      .select({ total: count() })
      .from(supportTickets)
      .where(eq(supportTickets.status, 'open'));
    return row?.total ?? 0;
  }

  /** Newest first, by (created, ID); `all` adds no status condition. */
  listForAdmin(query: AdminTicketListQuery): Promise<ListPage<SupportTicketRow>> {
    const { status, cursor, limit } = query;
    const where = status === 'all' ? undefined : eq(supportTickets.status, status);
    return keysetPage({
      request: {
        scope: 'admin.tickets',
        sort: 'createdAt',
        dir: 'desc',
        filters: { status },
        cursor,
        limit,
      },
      sort: TICKET_CREATED,
      id: TICKET_ID,
      fetch: ({ keys, keyset, orderBy, limit: rows }) =>
        this.database.db
          .select({ ...getTableColumns(supportTickets), ...keys })
          .from(supportTickets)
          .where(and(where, keyset))
          .orderBy(...orderBy)
          .limit(rows),
    });
  }

  close(id: string): Promise<SupportTicketRow | undefined> {
    return this.guarded(id, 'open', { status: 'closed', closedAt: sql`now()` });
  }

  /** An anonymised ticket never reopens. */
  reopen(id: string): Promise<SupportTicketRow | undefined> {
    return this.guarded(
      id,
      'closed',
      { status: 'open', closedAt: null },
      sql`${supportTickets.anonymisedAt} is null`,
    );
  }

  /** Every ticket of a customer, or carrying an address, that still holds text; in ID order. */
  lockHoldingTextOf(customerId: string, email: string): Promise<SupportTicketRow[]> {
    return this.database.db
      .select()
      .from(supportTickets)
      .where(
        and(
          sql`${supportTickets.anonymisedAt} is null`,
          or(eq(supportTickets.customerId, customerId), eq(supportTickets.email, email)),
        ),
      )
      .orderBy(asc(supportTickets.id))
      .for('update');
  }

  /** Closed tickets past their retention that still hold text; a row another run holds is skipped. */
  lockExpired(days: number, limit: number): Promise<SupportTicketRow[]> {
    return this.database.db
      .select()
      .from(supportTickets)
      .where(
        and(
          eq(supportTickets.status, 'closed'),
          sql`${supportTickets.anonymisedAt} is null`,
          olderThanDays(supportTickets.closedAt, days),
        ),
      )
      .orderBy(asc(supportTickets.closedAt), asc(supportTickets.id))
      .limit(limit)
      .for('update', { skipLocked: true });
  }

  /** Removes the text and address, and closes an open ticket; the close does not depend on its status. */
  async anonymise(id: string, placeholderEmail: string): Promise<void> {
    await this.database.db
      .update(supportTickets)
      .set({
        email: placeholderEmail,
        subject: DELETED_ACCOUNT_TEXT_REMOVED,
        message: DELETED_ACCOUNT_TEXT_REMOVED,
        status: 'closed',
        closedAt: sql`coalesce(${supportTickets.closedAt}, now())`,
        anonymisedAt: sql`now()`,
        updatedAt: sql`now()`,
      })
      .where(eq(supportTickets.id, id));
  }

  private async guarded(
    id: string,
    from: SupportTicketRow['status'],
    patch: TicketPatch,
    extra?: SQL,
  ): Promise<SupportTicketRow | undefined> {
    const [row] = await this.database.db
      .update(supportTickets)
      .set({ ...patch, updatedAt: sql`now()` })
      .where(and(eq(supportTickets.id, id), eq(supportTickets.status, from), extra))
      .returning();
    return row;
  }
}
