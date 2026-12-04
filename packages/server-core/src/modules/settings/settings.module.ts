import { Module } from '@nestjs/common';
import { AuditModule } from '../audit';
import { SettingsRepository } from './settings.repository';
import { SettingsService } from './settings.service';

/** Runtime settings with defaults, bounds, a short cache and audited changes. */
@Module({
  imports: [AuditModule],
  providers: [SettingsRepository, SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
