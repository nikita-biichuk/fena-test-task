// Starts everything the end to end journey needs and keeps it running until it is stopped:
// the compose services, a freshly migrated and seeded database of its own (`fena_test_task_e2e`), then the
// api, the worker and the web app. Playwright runs this as its `webServer` and waits for the web
// app, which starts last, so the api is already answering when the first test begins.
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { e2eDatabase, e2eRedisDatabase, ports, repoRoot, stackEnv } from './stack-env.mjs';

const env = stackEnv();
const database = new URL(env.DATABASE_URL);
const children = [];

function log(message) {
  console.log(`[e2e stack] ${message}`);
}

function run(command, args, { capture = false, input } = {}) {
  const result = spawnSync(command, args, {
    cwd: repoRoot,
    env,
    encoding: 'utf8',
    input,
    stdio: [
      input === undefined ? (capture ? 'ignore' : 'inherit') : 'pipe',
      capture ? 'pipe' : 'inherit',
      'inherit',
    ],
  });
  if (result.error || result.status !== 0) {
    const reason = result.error ? result.error.message : `exit code ${result.status}`;
    throw new Error(`"${command} ${args.join(' ')}" failed (${reason}).`);
  }
  return result.stdout ?? '';
}

function prepare() {
  log('starting Postgres, Redis and Mailpit (pnpm infra:up)');
  run('pnpm', ['infra:up']);

  const user = decodeURIComponent(database.username);
  const psql = (sql) =>
    run(
      'docker',
      ['compose', 'exec', '-T', 'postgres', 'psql', '-U', user, '-d', 'postgres', '-tAc', sql],
      { capture: true },
    ).trim();
  if (psql(`select 1 from pg_database where datname = '${e2eDatabase}'`) !== '1') {
    log(`creating the ${e2eDatabase} database`);
    psql(`create database ${e2eDatabase}`);
  }
  // Jobs left over from an earlier run must not touch the fresh data.
  run(
    'docker',
    ['compose', 'exec', '-T', 'redis', 'redis-cli', '-n', String(e2eRedisDatabase), 'flushdb'],
    { capture: true },
  );

  log('resetting the e2e database (drop, migrate, seed)');
  run('pnpm', ['db:reset']);
  log('adding older orders, so the admin lists have more than one page');
  run(
    'docker',
    [
      'compose',
      'exec',
      '-T',
      'postgres',
      'psql',
      '-U',
      user,
      '-d',
      e2eDatabase,
      '-v',
      'ON_ERROR_STOP=1',
      '-q',
    ],
    { input: readFileSync(new URL('./filler-orders.sql', import.meta.url), 'utf8') },
  );
  log('building the api and the worker');
  run('pnpm', ['--filter', '@fena-test-task/api', 'build']);
  run('pnpm', ['--filter', '@fena-test-task/worker', 'build']);
}

let stopping = false;
function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    // The children share this process group, so a signal to the group (what Playwright sends)
    // reaches them too. This covers the stack ending on its own, for example when one crashes.
    child.kill('SIGTERM');
  }
  setTimeout(() => process.exit(code), 500);
}

function start(name, args) {
  const child = spawn('pnpm', args, {
    cwd: repoRoot,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const prefix = (stream) => (chunk) => {
    for (const line of String(chunk).split('\n')) {
      if (line.trim()) stream.write(`[${name}] ${line}\n`);
    }
  };
  child.stdout.on('data', prefix(process.stdout));
  child.stderr.on('data', prefix(process.stderr));
  child.on('exit', (code) => {
    if (stopping) return;
    log(`${name} exited with code ${code}`);
    shutdown(code ?? 1);
  });
  children.push(child);
}

async function waitForApi() {
  const url = `http://localhost:${ports.api}/api/health/ready`;
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`The api did not become ready at ${url}.`);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

try {
  prepare();
  start('api', ['--filter', '@fena-test-task/api', 'start']);
  start('worker', ['--filter', '@fena-test-task/worker', 'start']);
  await waitForApi();
  start('web', [
    '--filter',
    '@fena-test-task/web',
    'exec',
    'vite',
    '--port',
    String(ports.web),
    '--strictPort',
    // Vite refuses a second dev server per project, which would make e2e and `pnpm dev` exclusive.
    '--bypass-lock',
  ]);
  log(`ready: web http://localhost:${ports.web}, api http://localhost:${ports.api}`);
} catch (error) {
  console.error(`[e2e stack] ${error.message}`);
  shutdown(1);
}
