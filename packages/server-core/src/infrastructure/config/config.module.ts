import { type DynamicModule, Module } from '@nestjs/common';
import {
  ApiConfig,
  AppConfig,
  WorkerConfig,
  loadApiConfigFromProcess,
  loadWorkerConfigFromProcess,
} from './app-config';

/**
 * Provides the validated config to every module, and fails the boot when the env is invalid.
 * Each process loads its own: `forApi()` validates the api variables, `forWorker()` the worker's.
 * Both provide `AppConfig` (what the two share); only `forApi()` provides `ApiConfig`, only
 * `forWorker()` `WorkerConfig`.
 */
@Module({})
export class ConfigModule {
  /** The config of the HTTP process: `ApiConfig`, also injectable as `AppConfig`. */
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

  /** The config of the worker: `WorkerConfig`, also injectable as `AppConfig`. */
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
