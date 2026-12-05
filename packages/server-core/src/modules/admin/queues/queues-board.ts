import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';
import { Injectable } from '@nestjs/common';
import { QUEUE_NAMES } from '@fena-test-task/shared';
import { QueuesService } from '../../../infrastructure/queue';

export const QUEUES_BOARD_PATH = '/api/admin/queues';

type BoardHandler = (req: unknown, res: unknown, next: (error?: unknown) => void) => void;

/**
 * Read only: it refuses retry, promote, remove, clean and pause (405), because every other admin
 * write is audited, so queue changes go through the audited admin actions (Retry on a failed email,
 * Simulate on a refund).
 */
@Injectable()
export class QueuesBoard {
  /** Call it with a request whose URL is relative to `QUEUES_BOARD_PATH`. */
  readonly handler: BoardHandler;

  constructor(queues: QueuesService) {
    const serverAdapter = new ExpressAdapter();
    serverAdapter.setBasePath(QUEUES_BOARD_PATH);
    createBullBoard({
      queues: Object.values(QUEUE_NAMES).map(
        (name) => new BullMQAdapter(queues.get(name), { readOnlyMode: true }),
      ),
      serverAdapter,
      options: { uiConfig: { boardTitle: 'Fena Test Task queues' } },
    });
    this.handler = serverAdapter.getRouter() as BoardHandler;
  }
}
