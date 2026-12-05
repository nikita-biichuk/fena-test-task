import { z } from 'zod';
import { normalizeEmail, type AuditTargetType, type EmailType } from '@fena-test-task/shared';
import type { Database } from '../../../infrastructure/database';
import { ValidationError } from '../../../infrastructure/errors';
import { checkEmailVariables } from '../domain/email-variables';
import { emailOutbox, type OutboxRow } from '../notifications.schema';

/** What the business code gives to send one email. */
export interface EnqueueEmailInput {
  type: EmailType;
  to: string;
  /** Values for the template variables. Numbers are stored as text. */
  variables: Record<string, string | number>;
  /** What the email is about, e.g. the order, so the outbox and the audit log line up. */
  target?: { type: AuditTargetType; id: string };
  /** Request ID to carry through to the job. Defaults to none. */
  requestId?: string;
}

const emailAddress = z.email();

/**
 * Writes one `pending` outbox row with the given database handle. Pass the open transaction
 * (or call it inside `TransactionRunner.run` through `OutboxService`) so the row exists only
 * if the change that caused it commits. Plain function, so scripts can use it without Nest.
 */
export async function enqueueEmail(db: Database, input: EnqueueEmailInput): Promise<OutboxRow> {
  const to = normalizeEmail(input.to);
  const variables = Object.fromEntries(
    Object.entries(input.variables).map(([name, value]) => [name, String(value)]),
  );
  const problems = [
    ...(emailAddress.safeParse(to).success
      ? []
      : [{ path: 'to', message: 'Not a valid email address.' }]),
    ...checkEmailVariables(input.type, variables),
  ];
  if (problems.length > 0)
    throw new ValidationError(problems, `The ${input.type} email is invalid.`);

  const [row] = await db
    .insert(emailOutbox)
    .values({
      type: input.type,
      toEmail: to,
      variables,
      targetType: input.target?.type ?? null,
      targetId: input.target?.id ?? null,
      requestId: input.requestId ?? null,
    })
    .returning();
  return row as OutboxRow;
}
