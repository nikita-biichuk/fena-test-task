import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import { Mailpit } from './mailpit';

interface Fixtures {
  /** Read only access to Mailpit, the inbox every email of the stack lands in. */
  mailpit: Mailpit;
  /** In the headed project, stops for a moment so a person can read the screen; does nothing headless. */
  beat: (page: Page, ms?: number) => Promise<void>;
  /** Opens one more browser context (its own cookies and cart), closed when the test ends. */
  newContext: () => Promise<BrowserContext>;
  /** Fails the test when the API answered 429 to anything, so a journey that trips the rate limit is loud. */
  rateLimitGuard: string[];
}

/**
 * `test` with the helpers every journey uses. `rateLimitGuard` runs for every test: the stack keeps
 * the real general rate limit (see AGENTS.md), so a journey must stay far below it.
 */
export const test = base.extend<Fixtures>({
  rateLimitGuard: [
    async ({ context }, use, testInfo) => {
      const limited: string[] = [];
      const sent = { reads: 0, writes: 0 };
      context.on('request', (request) => {
        if (!request.url().includes('/api/')) return;
        if (request.method() === 'GET' || request.method() === 'HEAD') sent.reads += 1;
        else sent.writes += 1;
      });
      context.on('response', (response) => {
        if (response.status() === 429) limited.push(response.url());
      });
      await use(limited);
      // How close a journey comes to the general rate limit (60 writes and 300 reads a minute per client).
      testInfo.annotations.push({
        type: 'api requests',
        description: `${sent.reads} reads, ${sent.writes} writes`,
      });
      expect(limited, 'the API rate limited this journey (429)').toEqual([]);
    },
    { auto: true },
  ],
  // eslint-disable-next-line no-empty-pattern -- Playwright reads the fixtures a function needs from its first parameter
  mailpit: async ({}, use) => {
    await use(new Mailpit());
  },
  // eslint-disable-next-line no-empty-pattern -- Playwright reads the fixtures a function needs from its first parameter
  beat: async ({}, use, testInfo) => {
    const headed = testInfo.project.name === 'headed';
    await use(async (page, ms = 1500) => {
      if (headed) await page.waitForTimeout(ms);
    });
  },
  newContext: async ({ browser, baseURL, rateLimitGuard }, use) => {
    const opened: BrowserContext[] = [];
    await use(async () => {
      const context = await browser.newContext({ baseURL: baseURL ?? '' });
      context.on('response', (response) => {
        if (response.status() === 429) rateLimitGuard.push(response.url());
      });
      opened.push(context);
      return context;
    });
    await Promise.all(opened.map((context) => context.close()));
  },
});

export { expect };
