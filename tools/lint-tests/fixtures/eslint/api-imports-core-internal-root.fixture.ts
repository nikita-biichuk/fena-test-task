// lint-as: apps/api/src/extra.ts
// expect: boundaries/dependencies
import { ApiModule } from '../../../packages/server-core/src/roots/api.module';
export const used = ApiModule;
