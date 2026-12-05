import { EMAIL_TEMPLATE_DEFINITIONS, EMAIL_TYPES } from '@fena-test-task/shared';
import type { Database } from '../../infrastructure/database';
import { emailTemplates } from './notifications.schema';

/**
 * Inserts the default template of every email type that has none. A template that exists is
 * never touched, so re-seeding cannot overwrite what an admin edited.
 */
export async function seedEmailTemplates(db: Database): Promise<void> {
  await db
    .insert(emailTemplates)
    .values(
      EMAIL_TYPES.map((type) => ({
        type,
        subject: EMAIL_TEMPLATE_DEFINITIONS[type].defaultSubject,
        bodyMarkdown: EMAIL_TEMPLATE_DEFINITIONS[type].defaultBodyMarkdown,
      })),
    )
    .onConflictDoNothing({ target: emailTemplates.type });
}
