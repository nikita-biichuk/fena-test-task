import { defineConfig, devices } from '@playwright/test';
import { ports } from './src/stack-env.mjs';

const baseURL = `http://localhost:${ports.web}`;

/**
 * One journey in a real browser against the whole stack. `pnpm e2e` runs it headless, `pnpm
 * e2e:headed` in a visible window with every step slowed down, so a person can watch it. The
 * `webServer` below brings up the compose services, a database of its own and the api, worker and
 * web app (see src/stack.mjs). It is not part of `pnpm test`.
 */
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.e2e.ts',
  outputDir: './test-results',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI']
    ? [['list'], ['html', { open: 'never', outputFolder: './playwright-report' }]]
    : [['list']],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'headless', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'headed',
      use: { ...devices['Desktop Chrome'], headless: false, launchOptions: { slowMo: 400 } },
    },
  ],
  webServer: {
    command: 'node src/stack.mjs',
    url: baseURL,
    // Compose pulls images and the apps build the first time, so give it room.
    timeout: 240_000,
    reuseExistingServer: !process.env['CI'],
    // Playwright's default is SIGKILL at once, which would leave the api, worker and web running.
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
