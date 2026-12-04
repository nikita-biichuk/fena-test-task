import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';
import { swcJsc } from '../../scripts/swc-options.mjs';

export default defineConfig({
  test: { name: 'server-core', environment: 'node' },
  // SWC keeps decorator metadata, which Nest needs to inject by class type.
  plugins: [swc.vite({ module: { type: 'es6' }, jsc: swcJsc })],
});
