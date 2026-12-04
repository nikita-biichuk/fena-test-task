import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Queue, type JobsOptions } from 'bullmq';
import { AppConfig } from '../config';
import { redisConnectionOptions } from '../redis';
import { ADD_TIMEOUT_MS } from './queue.constants';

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

  /**
   * Adds a job and resolves once Redis took it; throws if Redis fails or does not answer in time.
   * With Redis down the client queues the command and waits, and a caller on a request path must not.
   */
  async addWithin(
    queueName: string,
    jobName: string,
    data: object,
    options: JobsOptions,
    timeoutMs: number = ADD_TIMEOUT_MS,
  ): Promise<void> {
    const added = this.get(queueName).add(jobName, data, options);
    // Whoever loses the race below must not leave an unhandled rejection behind.
    added.catch(() => undefined);
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`Redis did not answer within ${timeoutMs} ms`)),
        timeoutMs,
      );
    });
    try {
      await Promise.race([added, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Registers (or updates) a repeating job under a fixed scheduler ID, so it is safe to call again.
   * Finished jobs are removed, and the last 100 failed ones are kept.
   */
  async upsertRepeat(
    queueName: string,
    schedulerId: string,
    everyMs: number,
    jobName: string,
  ): Promise<void> {
    const options: JobsOptions = { removeOnComplete: true, removeOnFail: 100 };
    await this.get(queueName).upsertJobScheduler(
      schedulerId,
      { every: everyMs },
      { name: jobName, opts: options },
    );
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([...this.queues.values()].map((queue) => queue.close()));
    this.queues.clear();
  }
}
