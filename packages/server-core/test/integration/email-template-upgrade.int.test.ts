import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { EMAIL_TEMPLATE_DEFINITIONS } from '@fena-test-task/shared';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { createPool } from '../../src/infrastructure/database';

/** The first `order_confirmation` default, before it listed subtotal, discount and VAT. */
const FIRST_DEFAULT_BODY =
  'Hello {{name}},\n\nThank you for your order **{{orderId}}**. Your payment was received.\n\n{{lines}}\n\nTotal paid: **{{total}} {{currency}}**\n';

/** The body of the first upgrade (0005): amounts followed by a separate `{{currency}}`. */
const SECOND_DEFAULT_BODY =
  'Hello {{name}},\n\nThank you for your order **{{orderId}}**. Your payment was received.\n\n{{lines}}\n\n- Subtotal: {{subtotal}} {{currency}}\n- Discount: {{discount}} {{currency}}\n- VAT: {{vat}} {{currency}}\n\nTotal paid: **{{total}} {{currency}}**\n';
const DEFAULT_SUBJECT = 'Your Fena Test Task order {{orderId}} is confirmed';

describe('the confirmation template upgrades', () => {
  let environment: TestEnvironment;
  let pool: ReturnType<typeof createPool>;
  const newDefault = EMAIL_TEMPLATE_DEFINITIONS.order_confirmation.defaultBodyMarkdown;

  const setTemplate = (body: string, subject = DEFAULT_SUBJECT) =>
    pool.query(
      `insert into email_templates (type, subject, body_markdown) values ('order_confirmation', $2, $1)
       on conflict (type) do update set body_markdown = excluded.body_markdown, subject = excluded.subject`,
      [body, subject],
    );
  const bodyNow = async () =>
    (
      await pool.query(
        `select body_markdown from email_templates where type = 'order_confirmation'`,
      )
    ).rows[0].body_markdown as string;
  const migrationFile = (name: string) => resolve(__dirname, '../../drizzle', name);
  const run = (name: string) => pool.query(readFileSync(migrationFile(name), 'utf8'));

  beforeAll(async () => {
    environment = await createTestEnvironment();
    pool = createPool(environment.databaseUrl, 2);
  });

  afterAll(async () => {
    await pool.end();
    await environment.cleanup();
  });

  describe('0005: subtotal, discount and VAT', () => {
    const migrate = () => run('0005_upgrade_confirmation_template.sql');

    it('gives a template that still holds the old default the next default', async () => {
      await setTemplate(FIRST_DEFAULT_BODY);
      await migrate();
      expect(await bodyNow()).toBe(SECOND_DEFAULT_BODY);
    });

    it('never overwrites a template an admin edited, even a small edit', async () => {
      const edited = `${FIRST_DEFAULT_BODY}Thanks again.\n`;
      await setTemplate(edited);
      await migrate();
      expect(await bodyNow()).toBe(edited);
    });

    it('a second run changes nothing', async () => {
      await setTemplate(SECOND_DEFAULT_BODY);
      await migrate();
      await migrate();
      expect(await bodyNow()).toBe(SECOND_DEFAULT_BODY);
    });
  });

  describe('0009: the currency sign inside each amount', () => {
    const migrate = () => run('0009_emails_show_currency.sql');

    it('gives a template that still holds the previous default the current default', async () => {
      await setTemplate(SECOND_DEFAULT_BODY);
      await migrate();
      expect(await bodyNow()).toBe(newDefault);
      expect(newDefault).not.toContain('{{currency}}');
    });

    it('leaves a template with an edited body as it is', async () => {
      const edited = `${SECOND_DEFAULT_BODY}Thanks again.\n`;
      await setTemplate(edited);
      await migrate();
      expect(await bodyNow()).toBe(edited);
    });

    it('leaves a template with an edited subject as it is, even when the body is the old default', async () => {
      await setTemplate(SECOND_DEFAULT_BODY, 'Thanks for your order {{orderId}}');
      await migrate();
      expect(await bodyNow()).toBe(SECOND_DEFAULT_BODY);
    });

    it('leaves a template that already has the current default as it is, and a second run changes nothing', async () => {
      await setTemplate(newDefault);
      await migrate();
      await migrate();
      expect(await bodyNow()).toBe(newDefault);
    });
  });

  describe('0012: the account_suspended template', () => {
    const migrate = () => run('0012_account_suspended_template.sql');
    const row = async () =>
      (
        await pool.query(
          `select subject, body_markdown from email_templates where type = 'account_suspended'`,
        )
      ).rows[0] as { subject: string; body_markdown: string } | undefined;
    const definition = EMAIL_TEMPLATE_DEFINITIONS.account_suspended;

    it('inserts the default text, which is the one the code ships', async () => {
      await pool.query(`delete from email_templates where type = 'account_suspended'`);
      await migrate();
      expect(await row()).toEqual({
        subject: definition.defaultSubject,
        body_markdown: definition.defaultBodyMarkdown,
      });
    });

    it('never overwrites a template an admin already edited, and a second run changes nothing', async () => {
      await pool.query(
        `update email_templates set subject = 'Account paused for {{name}}' where type = 'account_suspended'`,
      );
      await migrate();
      await migrate();
      expect((await row())?.subject).toBe('Account paused for {{name}}');
    });
  });
});
