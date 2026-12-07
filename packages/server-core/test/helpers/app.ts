import 'reflect-metadata';
import type { INestApplicationContext, ModuleMetadata, Type } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import { API_APP_OPTIONS, configureApi, configureWorker } from '../../src/bootstrap';
import { ApiModule } from '../../src/roots/api.module';
import { WorkerModule } from '../../src/roots/worker.module';
import { GENERAL_RATE_LIMITS, type GeneralRateLimits } from '../../src/infrastructure/security';
import { TICKET_RATE_LIMITS, type TicketRateLimits } from '../../src/modules/tickets';

type Customize = (builder: TestingModuleBuilder) => void;

/**
 * The general rate limit of the test apps: out of the way. A test file sends far more than 60
 * writes a minute from one address, and no test but the rate limit tests may trip it. A test of
 * the limit itself passes its own numbers through `customize` (see `general-rate-limit.int.test.ts`).
 */
export const TEST_GENERAL_RATE_LIMITS: GeneralRateLimits = {
  reads: 1_000_000,
  writes: 1_000_000,
  windowMs: 60_000,
};

/** The ticket creation limit of the test apps, lifted for the same reason; the ticket tests pass their own. */
export const TEST_TICKET_RATE_LIMITS: TicketRateLimits = { limit: 1_000_000, windowMs: 60_000 };

/** Builds the real API app, set up exactly like `apps/api` does, and starts it. The general rate limit is lifted unless `customize` overrides it. */
export async function createApiTestApp(
  options: { extra?: ModuleMetadata; customize?: Customize } = {},
): Promise<NestExpressApplication> {
  const builder = Test.createTestingModule({
    imports: [ApiModule, ...(options.extra?.imports ?? [])],
    controllers: options.extra?.controllers ?? [],
    providers: options.extra?.providers ?? [],
  });
  builder.overrideProvider(GENERAL_RATE_LIMITS).useValue(TEST_GENERAL_RATE_LIMITS);
  builder.overrideProvider(TICKET_RATE_LIMITS).useValue(TEST_TICKET_RATE_LIMITS);
  options.customize?.(builder);
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ ...API_APP_OPTIONS });
  configureApi(app);
  await app.init();
  return app;
}

/** Builds the real worker (application context, no HTTP) and starts it, so its queue workers run. */
export async function createWorkerTestApp(
  options: { root?: Type<unknown>; customize?: Customize } = {},
): Promise<INestApplicationContext> {
  const builder = Test.createTestingModule({ imports: [options.root ?? WorkerModule] });
  options.customize?.(builder);
  const moduleRef = await builder.compile();
  configureWorker(moduleRef);
  await moduleRef.init();
  return moduleRef;
}

/** Polls until `check` returns a value that is not undefined, or fails after the timeout. */
export async function waitFor<T>(
  check: () => Promise<T | undefined>,
  options: { timeoutMs?: number; intervalMs?: number; what?: string } = {},
): Promise<T> {
  const deadline = Date.now() + (options.timeoutMs ?? 20_000);
  for (;;) {
    const value = await check();
    if (value !== undefined) return value;
    if (Date.now() > deadline)
      throw new Error(`Timed out waiting for ${options.what ?? 'condition'}`);
    await new Promise((resolve) => setTimeout(resolve, options.intervalMs ?? 100));
  }
}
