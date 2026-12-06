import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      name: 'web',
      environment: 'jsdom',
      setupFiles: ['./test/setup.ts'],
      css: false,
      // A lazy admin route transforms its chunk on first visit and a long journey takes seconds, so under the full suite's load a test needs more than the 5 s `asyncUtilTimeout` of one wait.
      testTimeout: 15_000,
      // The fake API (`test/helpers/api.ts`) answers paths under /api, whatever apps/web/.env points at.
      env: { VITE_API_URL: '/api' },
    },
  }),
);
