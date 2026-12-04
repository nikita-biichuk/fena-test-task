import { Global, Module } from '@nestjs/common';
import { AppConfig, loadConfigFromProcess } from './app-config';

/** Provides the validated `AppConfig` to every module. Fails the boot when the env is invalid. */
@Global()
@Module({
  providers: [{ provide: AppConfig, useFactory: () => loadConfigFromProcess() }],
  exports: [AppConfig],
})
export class ConfigModule {}
