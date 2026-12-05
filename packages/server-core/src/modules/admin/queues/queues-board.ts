import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';
import { Injectable } from '@nestjs/common';
import { QUEUE_NAMES } from '@fena-test-task/shared';
import { QueuesService } from '../../../infrastructure/queue';

/** Where Bull Board is served inside the API, behind the admin guard. */
export const QUEUES_BOARD_PATH = '/api/admin/queues';

/** The members of an Express request or response Bull Board's router needs. */
export type BoardHandler = (req: unknown, res: unknown, next: (error?: unknown) => void) => void;

/**
 * Bull Board for every queue, built on the API's own queue producers, read only: it shows jobs,
 * their data, failures and counts, and refuses retry, promote, remove, clean and pause (405).
 * Every other admin write is audited, so queue changes go through the audited admin actions
 * (Retry on a failed email, Simulate on a refund). It is an Express router that
 * `QueuesBoardController` serves only after the admin guard let the request through.
 */
@Injectable()
export class QueuesBoard {
  /** The Express app of Bull Board: call it with a request whose URL is relative to `QUEUES_BOARD_PATH`. */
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
