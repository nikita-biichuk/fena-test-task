import { defineConfig } from 'vitest/config';
import { swcVitePlugin } from '../../scripts/swc-options.mjs';

export default defineConfig({
  test: { name: 'server-core', environment: 'node' },
  // SWC keeps decorator metadata, which Nest needs to inject by class type.
  plugins: [swcVitePlugin()],
});
