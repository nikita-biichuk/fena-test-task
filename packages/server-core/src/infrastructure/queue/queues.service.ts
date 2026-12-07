import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Queue, type JobsOptions } from 'bullmq';
import { AppConfig } from '../config';
import { redisConnectionOptions, withTimeout } from '../redis';
import { ADD_TIMEOUT_MS } from './queue.constants';

@Injectable()
export class QueuesService implements OnModuleDestroy {
  private readonly logger = new Logger(QueuesService.name);
  private readonly queues = new Map<string, Queue>();

  constructor(private readonly config: AppConfig) {}

  get(name: string): Queue {
    let queue = this.queues.get(name);
    if (!queue) {
      queue = new Queue(name, { connection: redisConnectionOptions(this.config.redisUrl) });
      queue.on('error', (error) => this.logger.warn(`Queue ${name} error: ${error.message}`));
      this.queues.set(name, queue);
    }
    return queue;
  }

  // With Redis down the client queues the command and
  // waits, which a caller on a request path must not.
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
    await withTimeout(added, timeoutMs, `Redis did not answer within ${timeoutMs} ms`);
  }

  // The queue name is the scheduler ID, so calling this again replaces the schedule instead of adding a
  // second one; finished jobs go, the last 100 failed ones stay. The worker calls it every 15 s, so
  // only a schedule that was missing (the first start, or a Redis flush) is worth a log line.
  async scheduleEvery(queueName: string, everyMs: number, jobName: string): Promise<void> {
    const options: JobsOptions = { removeOnComplete: true, removeOnFail: 100 };
    const queue = this.get(queueName);
    const existed = (await queue.getJobScheduler(queueName)) !== undefined;
    await queue.upsertJobScheduler(queueName, { every: everyMs }, { name: jobName, opts: options });
    if (!existed) this.logger.log(`Queue ${queueName} scheduled every ${everyMs} ms`);
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([...this.queues.values()].map((queue) => queue.close()));
    this.queues.clear();
  }
}
