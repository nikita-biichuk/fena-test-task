import { All, Controller, Next, Req, Res, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth';
import { QUEUES_BOARD_PATH, QueuesBoard } from './queues-board';

/** The part of a request this controller rewrites. */
interface BoardRequest {
  url: string;
}

/**
 * `/api/admin/queues`: Bull Board inside the API. The admin guard runs first, so a visitor gets
 * 401 and a customer 403 and never reaches the board. Everything under the path is handed to
 * Bull Board's own router with the URL made relative to its base path.
 */
@Controller('admin/queues')
@UseGuards(AdminGuard)
export class QueuesBoardController {
  constructor(private readonly board: QueuesBoard) {}

  @All(['', '*path'])
  serve(@Req() request: BoardRequest, @Res() response: unknown, @Next() next: () => void): void {
    request.url = request.url.slice(QUEUES_BOARD_PATH.length) || '/';
    this.board.handler(request, response, next);
  }
}
