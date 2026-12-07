import { Controller, Get, Header } from '@nestjs/common';
import { publicConfigSchema, type PublicConfig } from '@fena-test-task/shared';
import { SettingsService } from './settings.service';

@Controller('config')
export class PublicConfigController {
  constructor(private readonly settings: SettingsService) {}

  // Open to visitors, so it names each value it returns; a new setting is never public by default.
  @Get()
  @Header('Cache-Control', 'no-cache')
  async get(): Promise<PublicConfig> {
    return publicConfigSchema.parse(await this.settings.getAll());
  }
}
