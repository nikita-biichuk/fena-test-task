// lint-as: packages/server-core/src/roots/extra.module.ts
// expect: boundaries/dependencies
import { ConfigModule } from '../infrastructure/config/config.module';
export const used = ConfigModule;
