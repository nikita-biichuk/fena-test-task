import { defineConfig } from 'vitest/config';
import { swcVitePlugin } from '../../scripts/swc-options.mjs';

export default defineConfig({
  test: {
    name: 'worker',
    environment: 'node',
    // Same Testcontainers setup as server-core: the apps boot against real Postgres and Redis.
    globalSetup: ['../../packages/server-core/test/helpers/global-setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 120_000,
  },
  plugins: [swcVitePlugin()],
});
