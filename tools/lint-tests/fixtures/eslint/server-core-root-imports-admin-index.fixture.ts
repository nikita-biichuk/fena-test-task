// lint-as: packages/server-core/src/roots/extra.module.ts
// expect: pass
import { AdminModule } from '../modules/admin';
export const used = AdminModule;
