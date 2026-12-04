import { execFile, execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { beforeAll, describe, expect, it } from 'vitest';

const run = promisify(execFile);
const appDir = resolve(import.meta.dirname, '..');
const backendScript = resolve(appDir, '../../scripts/backend.mjs');
const main = resolve(appDir, 'dist/apps/worker/src/main.js');

// The real compiled app, started as a separate process, the way it runs in production.
describe('worker startup with a bad environment', () => {
  beforeAll(() => {
    execFileSync(process.execPath, [backendScript, 'build'], { cwd: appDir, stdio: 'ignore' });
  });

  const start = (env: Record<string, string>) =>
    run(process.execPath, [main], {
      cwd: appDir,
      env: { PATH: process.env['PATH'] ?? '', ...env },
    });

  it('exits with a non zero code and names every missing variable', async () => {
    await expect(start({})).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringMatching(/DATABASE_URL is required[\s\S]*REDIS_URL is required/),
    });
  });

  it('exits with a non zero code and names an invalid variable', async () => {
    await expect(
      start({
        DATABASE_URL: 'mysql://nope',
        REDIS_URL: 'redis://localhost:6379',
        WORKER_QUEUES: 'bogus',
      }),
    ).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringMatching(/DATABASE_URL must be a postgres:\/\/ URL/),
    });
  });
});
