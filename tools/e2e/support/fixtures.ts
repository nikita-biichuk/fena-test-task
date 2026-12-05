import { test as base, expect, type BrowserContext, type Page } from '@playwright/test';
import { Mailpit } from './mailpit';

interface Fixtures {
  mailpit: Mailpit;
  beat: (page: Page, ms?: number) => Promise<void>;
  newContext: () => Promise<BrowserContext>;
  rateLimitGuard: string[];
}

/**
 * The stack keeps the real general rate limit, so a journey must stay far below it
 * (`rateLimitGuard` runs for every test).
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
