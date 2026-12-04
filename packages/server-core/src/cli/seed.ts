import { run, withDatabase } from './run';
import { runSeeds, SEEDS } from './seeds';

// `pnpm db:seed` runs every seed, `pnpm db:seed <name>...` only the named ones. Every seed is
// safe to run again: customers and products are upserted by natural key, settings and
// templates are only inserted when missing, so an admin's edits survive.
run(async () => {
  const requested = process.argv.slice(2);
  const unknown = requested.filter((name) => !(name in SEEDS));
  if (unknown.length > 0) {
    throw new Error(
      `Unknown seed: ${unknown.join(', ')}. Available: ${Object.keys(SEEDS).join(', ')}`,
    );
  }
  const names = requested.length > 0 ? requested : Object.keys(SEEDS);

  await withDatabase((db) =>
    db.transaction((tx) => runSeeds(tx, names, (name) => console.log(`Seeded ${name}.`))),
  );
});
