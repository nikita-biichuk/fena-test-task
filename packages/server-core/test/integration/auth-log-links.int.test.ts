import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiTestApp } from '../helpers/app';
import { createTestEnvironment, type TestEnvironment } from '../helpers/environment';
import { captureLogLines } from '../helpers/log-capture';
import { CustomersService } from '../../src/modules/customers';
import { createDatabase, DatabaseService } from '../../src/infrastructure/database';
import { LOG_DESTINATION } from '../../src/infrastructure/logging';
import { seedEmailTemplates } from '../../src/modules/notifications';

// Kept apart from auth.int.test.ts, which runs with AUTH_LOG_MAGIC_LINKS=false: Nest keeps one
// logger per process, so two apps with different log captures cannot share a test file.
describe('AUTH_LOG_MAGIC_LINKS=true (AC-7)', () => {
  let environment: TestEnvironment;
  let api: NestExpressApplication;
  const { destination, lines } = captureLogLines();

  beforeAll(async () => {
    environment = await createTestEnvironment({
      LOG_LEVEL: 'info',
      AUTH_LOG_MAGIC_LINKS: 'true',
    });
    api = await createApiTestApp({
      customize: (builder) => builder.overrideProvider(LOG_DESTINATION).useValue(destination),
    });
    await seedEmailTemplates(createDatabase(api.get(DatabaseService).pool));
  });

  afterAll(async () => {
    await api.close();
    await environment.cleanup();
  });

  it('also prints the link to the API console, and the printed link works', async () => {
    const email = `dev-${randomUUID()}@example.com`;
    await api.get(CustomersService).upsertByEmail({
      name: 'Dev Buyer',
      email,
      deliveryCountry: 'GB',
      orderCurrency: 'GBP',
    });
    await request(api.getHttpServer())
      .post('/api/auth/customer/login-link')
      .send({ email })
      .expect(202);

    const line = lines.find((entry) => String(entry['msg']).includes('/login/verify#token='));
    expect(line).toBeDefined();
    const token = /#token=([A-Za-z0-9_-]+)/.exec(String(line?.['msg']))?.[1] as string;
    expect(token).toHaveLength(43);
    // The email address is not part of the log line.
    expect(JSON.stringify(line)).not.toContain(email);

    await request(api.getHttpServer())
      .post('/api/auth/customer/session')
      .send({ token })
      .expect(200);
  });
});
