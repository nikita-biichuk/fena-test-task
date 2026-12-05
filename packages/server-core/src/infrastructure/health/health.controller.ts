import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { DependencyUnavailableError } from '../errors';
import { SkipGeneralRateLimit } from '../security';
import { HealthService, type Readiness } from './health.service';

/** Liveness and readiness probes for the orchestrator. */
@Controller('health')
@SkipThrottle()
@SkipGeneralRateLimit()
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /** Answers 200 while the process runs. Checks nothing else, so a dependency outage never restarts it. */
  @Get('live')
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  /** Answers 200 when Postgres and Redis answer, else 503 naming the ones that do not. */
  @Get('ready')
  async ready(): Promise<{ status: 'ok'; dependencies: Readiness }> {
    const dependencies = await this.health.check();
    const down = Object.entries(dependencies)
      .filter(([, status]) => status === 'down')
      .map(([name]) => name);
    if (down.length > 0) {
      throw new DependencyUnavailableError(`Not ready: ${down.join(', ')} unavailable.`, {
        extensions: { dependencies },
      });
    }
    return { status: 'ok', dependencies };
  }
}
