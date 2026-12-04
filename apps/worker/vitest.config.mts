import { defineConfig } from 'vitest/config';
import { swcVitePlugin } from '../../scripts/swc-options.mjs';

export default defineConfig({
  test: { name: 'worker', environment: 'node' },
  plugins: [swcVitePlugin()],
});
