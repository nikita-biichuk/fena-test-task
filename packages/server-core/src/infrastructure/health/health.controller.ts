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
