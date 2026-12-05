import { randomUUID } from 'node:crypto';
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { DiscoveryService, Reflector } from '@nestjs/core';
import { Worker, type Job } from 'bullmq';
import { WorkerConfig } from '../../config';
import { RequestContext, scrubEmails } from '../../logging';
import { redisConnectionOptions } from '../../redis';
import { QUEUE_SCHEDULE_REFRESH_MS } from '../queue.constants';
import {
  QUEUE_PROCESSOR_METADATA,
  type QueueJobHandler,
  type QueueProcessorOptions,
} from './queue-processor';

interface ProcessorMetadata {
  queue: string;
  options: QueueProcessorOptions;
}

/**
 * Starts a BullMQ worker for every `@QueueProcessor` provider whose queue is enabled by
 * `WORKER_QUEUES`. Each job runs inside the request ID it was enqueued with, so its log lines
 * and audit rows match the request that caused it. Handlers with a `setup()` (the repeating
 * sweepers) have it run again on a timer: Redis can lose its data (a flush, a restore without
 * AOF) while the worker runs, and the repeat schedules would be gone until the next restart.
 */
@Injectable()
export class WorkerRunner implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(WorkerRunner.name);
  private readonly workers = new Map<string, Worker>();
  private readonly scheduled: Array<{ queue: string; setup: () => Promise<void> }> = [];
  private refreshTimer: NodeJS.Timeout | undefined;
  private refreshing = false;

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly reflector: Reflector,
    private readonly config: WorkerConfig,
    @Inject(QUEUE_SCHEDULE_REFRESH_MS) private readonly refreshMs: number,
  ) {}

  /** Names of the queues this process consumes. */
  get activeQueues(): string[] {
    return [...this.workers.keys()];
  }

  async onApplicationBootstrap(): Promise<void> {
    for (const wrapper of this.discovery.getProviders()) {
      const { instance, metatype } = wrapper;
      if (!instance || typeof metatype !== 'function') continue;
      const meta = this.reflector.get<ProcessorMetadata | undefined>(
        QUEUE_PROCESSOR_METADATA,
        metatype,
      );
      if (!meta) continue;
      if (!(this.config.workerQueues as readonly string[]).includes(meta.queue)) {
        this.logger.log(`Queue ${meta.queue} is not enabled for this worker, skipping`);
        continue;
      }
      await this.start(meta, instance as QueueJobHandler);
    }
    this.logger.log(`Worker consuming queues: ${this.activeQueues.join(', ') || 'none'}`);
    if (this.scheduled.length > 0) {
      this.refreshTimer = setInterval(() => void this.refreshSchedules(), this.refreshMs);
      this.refreshTimer.unref();
    }
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.refreshTimer);
    // close() lets running jobs finish first. The shutdown timeout in shutdown.ts caps the wait.
    await Promise.all([...this.workers.values()].map((worker) => worker.close()));
    this.workers.clear();
  }

  /**
   * Registers every repeat schedule again. Idempotent (each scheduler has a fixed ID), so it is
   * safe on a timer: it restores a schedule Redis lost and leaves a live one where it is.
   */
  async refreshSchedules(): Promise<void> {
    if (this.refreshing) return;
    this.refreshing = true;
    try {
      for (const { queue, setup } of this.scheduled) {
        try {
          await setup();
        } catch (error) {
          this.logger.warn(
            `Could not refresh the schedule of ${queue}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    } finally {
      this.refreshing = false;
    }
  }

  private async start(meta: ProcessorMetadata, handler: QueueJobHandler): Promise<void> {
    const worker = new Worker(
      meta.queue,
      (job: Job, token?: string) =>
        RequestContext.run(requestIdOf(job), () => handler.process(job, token)),
      {
        connection: redisConnectionOptions(this.config.redisUrl),
        concurrency: meta.options.concurrency ?? 1,
      },
    );
    worker.on('error', (error) => this.logger.warn(`Worker ${meta.queue} error: ${error.message}`));
    worker.on('failed', (job, error) =>
      RequestContext.run(job ? requestIdOf(job) : randomUUID(), () =>
        this.logger.warn(
          `Job ${job?.name ?? '?'} on ${meta.queue} failed (attempt ${job?.attemptsStarted ?? '?'}): ${scrubEmails(error.message)}`,
        ),
      ),
    );
    await worker.waitUntilReady();
    this.workers.set(meta.queue, worker);
    if (handler.setup) {
      const setup = handler.setup.bind(handler);
      this.scheduled.push({ queue: meta.queue, setup });
      await setup();
    }
  }
}

function requestIdOf(job: Job): string {
  const id = (job.data as { requestId?: unknown } | undefined)?.requestId;
  return typeof id === 'string' && id ? id : randomUUID();
}
