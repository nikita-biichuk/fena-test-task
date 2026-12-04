import { Controller, Get } from '@nestjs/common';
import type { AppInfo } from '@fena-test-task/shared';
import { StatusService } from './status.service';

@Controller()
export class StatusController {
  // No @Inject token: Nest resolves StatusService from the emitted constructor metadata.
  constructor(private readonly statusService: StatusService) {}

  @Get()
  getStatus(): AppInfo {
    return this.statusService.getStatus();
  }
}
