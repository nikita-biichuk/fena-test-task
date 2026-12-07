import { Module } from '@nestjs/common';
import { PublicConfigController } from './public-config.controller';
import { SettingsModule } from './settings.module';

/** Loaded by the API process only. */
@Module({
  imports: [SettingsModule],
  controllers: [PublicConfigController],
})
export class SettingsHttpModule {}
