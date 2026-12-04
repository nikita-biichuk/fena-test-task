import { defineConfig } from 'vitest/config';

// One runner for every workspace. Each project keeps its own config next to its code.
export default defineConfig({
  test: {
    projects: ['apps/*', 'packages/*', 'tools/*'],
  },
});
