// lint-as: apps/worker/src/extra.ts
// expect: boundaries/dependencies
import { WorkerModule } from '../../../packages/server-core/src/roots/worker.module';
export const used = WorkerModule;
