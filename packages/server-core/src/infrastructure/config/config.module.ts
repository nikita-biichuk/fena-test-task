import { type DynamicModule, Module } from '@nestjs/common';
import {
  ApiConfig,
  AppConfig,
  WorkerConfig,
  loadApiConfigFromProcess,
  loadWorkerConfigFromProcess,
} from './app-config';

/**
 * Each process loads its own config: `forApi()` provides `ApiConfig` and `AppConfig`, `forWorker()`
 * provides `WorkerConfig` and `AppConfig`.
 */
@Module({})
export class ConfigModule {
  static forApi(): DynamicModule {
    return {
      module: ConfigModule,
      global: true,
      providers: [
        { provide: ApiConfig, useFactory: () => loadApiConfigFromProcess() },
        { provide: AppConfig, useExisting: ApiConfig },
      ],
      exports: [ApiConfig, AppConfig],
    };
  }

  static forWorker(): DynamicModule {
    return {
      module: ConfigModule,
      global: true,
      providers: [
        { provide: WorkerConfig, useFactory: () => loadWorkerConfigFromProcess() },
        { provide: AppConfig, useExisting: WorkerConfig },
      ],
      exports: [WorkerConfig, AppConfig],
    };
  }
}
