// lint-as: packages/server-core/src/roots/extra.module.ts
// expect: pass
import { ConfigModule } from '../infrastructure/config';
export const used = ConfigModule;
