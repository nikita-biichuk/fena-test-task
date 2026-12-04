import { defineConfig } from 'vitest/config';

// One runner for every workspace. Each project keeps its own config next to its code.
export default defineConfig({
  test: {
    // The Playwright journey (tools/e2e) is not a Vitest project: `pnpm e2e` runs it.
    projects: ['apps/*', 'packages/*', 'tools/*', '!tools/e2e'],
  },
});
