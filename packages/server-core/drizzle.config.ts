import { defineConfig } from 'drizzle-kit';

// Each module and infrastructure folder owns its tables in `<name>.schema.ts`. One migration history for all of them,
// generated with `pnpm db:generate` and committed. Only `pnpm db:migrate` applies it.
export default defineConfig({
  dialect: 'postgresql',
  schema: ['./src/modules/*/*.schema.ts', './src/infrastructure/*/*.schema.ts'],
  out: './drizzle',
});
