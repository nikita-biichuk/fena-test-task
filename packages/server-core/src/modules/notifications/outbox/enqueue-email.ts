import { z } from 'zod';
import { normalizeEmail, type AuditTargetType, type EmailType } from '@fena-test-task/shared';
import type { Database } from '../../../infrastructure/database';
import { ValidationError } from '../../../infrastructure/errors';
import { checkEmailVariables } from '../domain/email-variables';
import { emailOutbox, type OutboxRow } from '../notifications.schema';

export interface EnqueueEmailInput {
  type: EmailType;
  to: string;
  /** Numbers are stored as text. */
  variables: Record<string, string | number>;
  target?: { type: AuditTargetType; id: string };
  requestId?: string;
}

const emailAddress = z.email();

/**
 * Pass the open transaction (or call it inside `TransactionRunner.run` through `OutboxService`) so
 * the row exists only if the change that caused it commits. A plain function, so scripts can use it
 * without Nest.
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
