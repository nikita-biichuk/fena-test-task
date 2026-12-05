import { All, Controller, Next, Req, Res, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../../auth';
import { QUEUES_BOARD_PATH, QueuesBoard } from './queues-board';

interface BoardRequest {
  url: string;
}

/**
 * The admin guard runs first, so a visitor gets 401 and a customer 403 and never reaches the board.
 */
@Controller('admin/queues')
@UseGuards(AdminGuard)
export class QueuesBoardController {
  constructor(private readonly board: QueuesBoard) {}

  @All(['', '*path'])
  serve(@Req() request: BoardRequest, @Res() response: unknown, @Next() next: () => void): void {
    const original = request.url;
    request.url = original.slice(QUEUES_BOARD_PATH.length) || '/';
    // If Bull Board passes the request on, later routes must see the URL that was really asked for.
    this.board.handler(request, response, () => {
      request.url = original;
      next();
    });
  }
}
