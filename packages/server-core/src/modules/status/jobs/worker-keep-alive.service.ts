import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnApplicationBootstrap,
} from '@nestjs/common';

const KEEP_ALIVE_INTERVAL_MS = 60_000;

/**
 * Placeholder that keeps the worker process running until queues arrive in spec 2.
 * Spec 2 replaces it with real job processors.
 */
@Injectable()
export class WorkerKeepAliveService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('Worker');
  private timer: NodeJS.Timeout | undefined;

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => undefined, KEEP_ALIVE_INTERVAL_MS);
    this.logger.log('Worker started');
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }
}
