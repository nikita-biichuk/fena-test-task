// Starts Postgres, Redis and Mailpit (`docker compose up -d --wait`), and first starts Docker
// itself when it is not running (Docker Desktop on macOS and Windows). Containers already up are
// left as they are, so this is quick to run before every `pnpm dev`. Run with `pnpm infra:up`.
import { spawnSync } from 'node:child_process';

const DOCKER_START_TIMEOUT_MS = 120_000;
const POLL_INTERVAL_MS = 2_000;

function dockerIsRunning() {
  return spawnSync('docker', ['info'], { stdio: 'ignore' }).status === 0;
}

function startDockerDesktop() {
  if (process.platform === 'darwin') {
    return spawnSync('open', ['-a', 'Docker'], { stdio: 'ignore' }).status === 0;
  }
  if (process.platform === 'win32') {
    const desktop = 'C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe';
    return spawnSync('cmd', ['/c', 'start', '', desktop], { stdio: 'ignore' }).status === 0;
  }
  return false;
}

async function ensureDocker() {
  if (dockerIsRunning()) return;
  if (!startDockerDesktop()) {
    console.error('Docker is not running. Start it (for example `sudo systemctl start docker`).');
    process.exit(1);
  }
  console.log('Docker is not running, starting Docker Desktop...');
  const deadline = Date.now() + DOCKER_START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    if (dockerIsRunning()) {
      console.log('Docker is up.');
      return;
    }
  }
  console.error(
    `Docker did not start within ${DOCKER_START_TIMEOUT_MS / 1000}s. Start it and retry.`,
  );
  process.exit(1);
}

await ensureDocker();
const compose = spawnSync('docker', ['compose', 'up', '-d', '--wait'], { stdio: 'inherit' });
process.exit(compose.status ?? 1);
