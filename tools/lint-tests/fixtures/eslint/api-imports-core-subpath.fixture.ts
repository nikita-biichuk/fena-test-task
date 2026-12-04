// lint-as: apps/api/src/extra.ts
// expect: no-restricted-imports
import { ApiModule } from '@fena/server-core/src/roots/api.module';
export const used = ApiModule;
