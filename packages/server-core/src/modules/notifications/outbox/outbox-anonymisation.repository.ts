import { Injectable } from '@nestjs/common';
import { DELETED_ACCOUNT_TEXT_REMOVED } from '@fena-test-task/shared';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import { DatabaseService } from '../../../infrastructure/database';
import { allSecretVariableNames } from '../domain/email-variables';
import { emailOutbox } from '../notifications.schema';

const ANONYMISED_CONTENT = DELETED_ACCOUNT_TEXT_REMOVED;

const RECIPIENT_DELETED = 'The recipient deleted their account, nothing was sent.';

// Free text an admin typed that may name the person (the reason of a rejected refund).
const FREE_TEXT_VARIABLES = ['reason'];

const SECRET_VARIABLES = allSecretVariableNames();

/** The rows of one person: by who the email is about, which orders it is about and where it went. */
export interface OutboxOwner {
  customerId: string;
  orderIds: readonly string[];
  emails: readonly string[];
}

/** Rewrites the outbox rows of a deleted account. */
@Injectable()
export class OutboxAnonymisationRepository {
  constructor(private readonly database: DatabaseService) {}

  // A row already rendered keeps its stored bodies, which name the customer: they are replaced. An
  // unrendered one renders later from the anonymised variables. A row not yet sent can no longer
  // reach anyone (the placeholder cannot receive mail), so it ends as failed with the reason
  // instead of retrying into the dead letter queue.
  async anonymise(owner: OutboxOwner, anonymous: { email: string; name: string }): Promise<number> {
    const rendered = sql`${emailOutbox.renderedAt} is not null`;
    const unsent = sql`${emailOutbox.status} in ('pending', 'queued')`;
    const hidden = (column: AnyPgColumn) =>
      sql`case when ${rendered} then ${ANONYMISED_CONTENT} else ${column} end`;
    const ifUnsent = (column: AnyPgColumn, value: ReturnType<typeof sql>) =>
      sql`case when ${unsent} then ${value} else ${column} end`;
    const rows = await this.database.db
      .update(emailOutbox)
      .set({
        toEmail: anonymous.email,
        variables: this.anonymousVariables(anonymous.name),
        subject: hidden(emailOutbox.subject),
        bodyHtml: hidden(emailOutbox.bodyHtml),
        bodyText: hidden(emailOutbox.bodyText),
        status: ifUnsent(emailOutbox.status, sql`'failed'`),
        failedAt: ifUnsent(emailOutbox.failedAt, sql`now()`),
        lastError: ifUnsent(emailOutbox.lastError, sql`${RECIPIENT_DELETED}::text`),
        updatedAt: sql`now()`,
      })
      .where(
        or(
          and(eq(emailOutbox.targetType, 'customer'), eq(emailOutbox.targetId, owner.customerId)),
          owner.orderIds.length > 0
            ? and(
                eq(emailOutbox.targetType, 'order'),
                inArray(emailOutbox.targetId, [...owner.orderIds]),
              )
            : undefined,
          owner.emails.length > 0 ? inArray(emailOutbox.toEmail, [...owner.emails]) : undefined,
        ),
      )
      .returning({ id: emailOutbox.id });
    return rows.length;
  }

  private anonymousVariables(name: string) {
    const replace = (variable: string, value: string) =>
      sql`case when jsonb_exists(${emailOutbox.variables}, ${variable}) then jsonb_build_object(${variable}::text, ${value}::text) else '{}'::jsonb end`;
    return [
      ['name', name],
      ...FREE_TEXT_VARIABLES.map((variable) => [variable, ANONYMISED_CONTENT]),
      ...SECRET_VARIABLES.map((variable) => [variable, ANONYMISED_CONTENT]),
    ].reduce(
      (variables, [variable, value]) =>
        sql`(${variables} || ${replace(variable as string, value as string)})`,
      sql`${emailOutbox.variables}`,
    );
  }
}
