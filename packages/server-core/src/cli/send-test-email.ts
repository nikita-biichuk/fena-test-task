import { enqueueEmail } from '../modules/notifications';
import { run, withDatabase } from './run';

// `pnpm email:test [address]`: writes one `test` email to the outbox. A running worker relays it
// and sends it through SMTP, so it shows up in the Mailpit inbox (http://localhost:8025).
run(() =>
  withDatabase(async (db) => {
    const to = process.argv[2] ?? 'test@example.com';
    const row = await enqueueEmail(db, {
      type: 'test',
      to,
      variables: { name: 'Fena Test Task developer' },
    });
    console.log(
      `Queued test email ${row.id} for ${to}. Start the worker, then open http://localhost:8025`,
    );
  }),
);
