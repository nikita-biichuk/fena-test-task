import fsd from '@feature-sliced/steiger-plugin';
import { defineConfig } from 'steiger';

export default defineConfig([
  ...fsd.configs.recommended,
  {
    // Test files are not part of a slice's public API.
    ignores: ['**/*.test.ts', '**/*.test.tsx', '**/test-setup.ts', '**/test-controls.ts'],
  },
]);
