import { Injectable } from '@nestjs/common';
import { APP_NAME, type AppInfo } from '@fena-test-task/shared';

@Injectable()
export class StatusService {
  getStatus(): AppInfo {
    return { name: APP_NAME, status: 'ok' };
  }
}
