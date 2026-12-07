import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { DependencyUnavailableError } from '../errors';
import { SkipGeneralRateLimit } from '../security';
import { HealthService, type Readiness } from './health.service';

@Controller('health')
@SkipThrottle()
@SkipGeneralRateLimit()
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /** Checks nothing else, so a dependency outage never restarts the process. */
  @Get('live')
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  /**
   * A monitor's view of the background process, which opens no port: 503 when no worker has
   * written a heartbeat lately. Not part of `ready`, since restarting an api never helps a worker.
   */
  @Get('worker')
  async worker(): Promise<{ status: 'ok'; workers: number }> {
    const workers = await this.health.liveWorkers().catch(() => 0);
    if (workers === 0) {
      throw new DependencyUnavailableError('No worker heartbeat in the last 30 seconds.');
    }
    return { status: 'ok', workers };
  }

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
