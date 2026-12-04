import { loadConfigFromProcess } from '../modules/config';
import { createDatabase, createPool } from '../modules/database';
import { enqueueEmail } from '../modules/notifications';
import { run } from './run';

// `pnpm email:test [address]`: writes one `test` email to the outbox. A running worker relays it
// and sends it through SMTP, so it shows up in the Mailpit inbox (http://localhost:8025).
run(async () => {
  const to = process.argv[2] ?? 'test@example.com';
  const config = loadConfigFromProcess();
  const pool = createPool(config.databaseUrl, 1);
  try {
    const row = await enqueueEmail(createDatabase(pool), {
      type: 'test',
      to,
      variables: { name: 'Fena developer' },
    });
    console.log(
      `Queued test email ${row.id} for ${to}. Start the worker, then open http://localhost:8025`,
    );
  } finally {
    await pool.end();
  }
});
