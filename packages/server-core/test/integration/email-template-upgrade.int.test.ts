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
/** The body migration 0009 gave: the currency sign inside each amount. */
const THIRD_DEFAULT_BODY =
  'Hello {{name}},\n\nThank you for your order **{{orderId}}**. Your payment was received.\n\n{{lines}}\n\n- Subtotal: {{subtotal}}\n- Discount: {{discount}}\n- VAT: {{vat}}\n\nTotal paid: **{{total}}**\n';
/** The `account_suspended` default of migration 0012, before it named the support address. */
const SUSPENDED_FIRST_BODY =
  'Hello {{name}},\n\nSomeone asked for a login link for your Fena Test Task account, but the account is suspended, so we did not send one.\n\nPlease contact support if you think this is a mistake.\n';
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
      expect(await bodyNow()).toBe(THIRD_DEFAULT_BODY);
      expect(THIRD_DEFAULT_BODY).not.toContain('{{currency}}');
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
      await setTemplate(THIRD_DEFAULT_BODY);
      await migrate();
      await migrate();
      expect(await bodyNow()).toBe(THIRD_DEFAULT_BODY);
    });
  });

  describe('0018: the order link, VAT rate and country', () => {
    const migrate = () => run('0018_confirmation_email_order_link.sql');

    it('gives a template that still holds the previous default the current default', async () => {
      await setTemplate(THIRD_DEFAULT_BODY);
      await migrate();
      expect(await bodyNow()).toBe(newDefault);
      expect(newDefault).toContain('{{orderUrl}}');
    });

    it('leaves an edited body or subject as it is, and a second run changes nothing', async () => {
      const edited = `${THIRD_DEFAULT_BODY}Thanks again.\n`;
      await setTemplate(edited);
      await migrate();
      expect(await bodyNow()).toBe(edited);
      await setTemplate(THIRD_DEFAULT_BODY, 'Thanks for your order {{orderId}}');
      await migrate();
      expect(await bodyNow()).toBe(THIRD_DEFAULT_BODY);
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

    it('inserts the default text of its day, which 0017 then moves on', async () => {
      await pool.query(`delete from email_templates where type = 'account_suspended'`);
      await migrate();
      expect(await row()).toEqual({
        subject: definition.defaultSubject,
        body_markdown: SUSPENDED_FIRST_BODY,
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

  describe('0017: the account_suspended text names the support address', () => {
    const migrate = () => run('0017_account_suspended_support_email.sql');
    const OLD_BODY = SUSPENDED_FIRST_BODY;
    const OLD_SUBJECT = 'Your Fena Test Task account is suspended';
    const definition = EMAIL_TEMPLATE_DEFINITIONS.account_suspended;
    const set = (body: string, subject = OLD_SUBJECT) =>
      pool.query(
        `insert into email_templates (type, subject, body_markdown) values ('account_suspended', $2, $1)
         on conflict (type) do update set body_markdown = excluded.body_markdown, subject = excluded.subject`,
        [body, subject],
      );
    const bodyOf = async () =>
      (
        await pool.query(
          `select body_markdown from email_templates where type = 'account_suspended'`,
        )
      ).rows[0].body_markdown as string;

    it('gives a template that still holds the old default the new default, which names {{supportEmail}}', async () => {
      await set(OLD_BODY);
      await migrate();
      expect(await bodyOf()).toBe(definition.defaultBodyMarkdown);
      expect(definition.defaultBodyMarkdown).toContain('{{supportEmail}}');
    });

    it('leaves a template with an edited body as it is', async () => {
      const edited = `${OLD_BODY}Thanks.\n`;
      await set(edited);
      await migrate();
      expect(await bodyOf()).toBe(edited);
    });

    it('leaves a template with an edited subject as it is, even when the body is the old default', async () => {
      await set(OLD_BODY, 'Account paused for {{name}}');
      await migrate();
      expect(await bodyOf()).toBe(OLD_BODY);
    });

    it('a second run changes nothing, and a template already on the new default stays', async () => {
      await set(OLD_BODY);
      await migrate();
      await migrate();
      expect(await bodyOf()).toBe(definition.defaultBodyMarkdown);
    });
  });
  describe('0021: the support_ticket_received template', () => {
    const migrate = () => run('0021_support_ticket_template.sql');
    const row = async () =>
      (
        await pool.query(
          `select subject, body_markdown from email_templates where type = 'support_ticket_received'`,
        )
      ).rows[0] as { subject: string; body_markdown: string } | undefined;
    const definition = EMAIL_TEMPLATE_DEFINITIONS.support_ticket_received;

    it('is already inserted by the migrations, with the default text of the shared definition', async () => {
      expect(await row()).toEqual({
        subject: definition.defaultSubject,
        body_markdown: definition.defaultBodyMarkdown,
      });
    });

    it('never overwrites a template an admin edited, and a second run changes nothing', async () => {
      await pool.query(
        `update email_templates set subject = 'Ticket {{ticketNumber}} received' where type = 'support_ticket_received'`,
      );
      await migrate();
      await migrate();
      expect((await row())?.subject).toBe('Ticket {{ticketNumber}} received');
    });

    it('inserts the default again when the row is missing', async () => {
      await pool.query(`delete from email_templates where type = 'support_ticket_received'`);
      await migrate();
      expect((await row())?.body_markdown).toBe(definition.defaultBodyMarkdown);
    });
  });
});
