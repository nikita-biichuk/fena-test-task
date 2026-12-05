import { defineConfig } from 'vitest/config';
import { swcVitePlugin } from '../../scripts/swc-options.mjs';

export default defineConfig({
  test: {
    name: 'server-core',
    environment: 'node',
    // Real Postgres, Redis and Mailpit from Testcontainers. Docker is the only requirement.
    globalSetup: ['./test/helpers/global-setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
  // SWC keeps decorator metadata, which Nest needs to inject by class type.
  plugins: [swcVitePlugin()],
});
