import { enqueueEmail } from '../modules/notifications';
import { run, withDatabase } from './run';

// A running worker relays the row through SMTP, so it shows in the Mailpit inbox (:8025).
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
