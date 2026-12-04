import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import { AppConfig } from '../config';
import { redisConnectionOptions } from '../redis';

/** Hands out one BullMQ producer per queue name. Producers are created on first use. */
@Injectable()
export class QueuesService implements OnModuleDestroy {
  private readonly logger = new Logger(QueuesService.name);
  private readonly queues = new Map<string, Queue>();

  constructor(private readonly config: AppConfig) {}

  /** The producer for a queue. */
  get(name: string): Queue {
    let queue = this.queues.get(name);
    if (!queue) {
      queue = new Queue(name, { connection: redisConnectionOptions(this.config.redisUrl) });
      queue.on('error', (error) => this.logger.warn(`Queue ${name} error: ${error.message}`));
      this.queues.set(name, queue);
    }
    return queue;
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([...this.queues.values()].map((queue) => queue.close()));
    this.queues.clear();
  }
}
