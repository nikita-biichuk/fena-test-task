import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';
import { swcJsc } from '../../scripts/swc-options.mjs';

export default defineConfig({
  test: { name: 'worker', environment: 'node' },
  plugins: [swc.vite({ module: { type: 'es6' }, jsc: swcJsc })],
});
