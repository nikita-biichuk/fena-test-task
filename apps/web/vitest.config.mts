import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      name: 'web',
      environment: 'jsdom',
      setupFiles: ['./src/shared/config/test-setup.ts'],
      css: false,
      // The fake API (`test-api.ts`) answers paths under /api, whatever apps/web/.env points at.
      env: { VITE_API_URL: '/api' },
    },
  }),
);
