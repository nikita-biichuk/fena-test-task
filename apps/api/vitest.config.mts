import { defineConfig } from 'vitest/config';
import { swcVitePlugin } from '../../scripts/swc-options.mjs';

export default defineConfig({
  test: { name: 'api', environment: 'node' },
  plugins: [swcVitePlugin()],
});
