// lint-as: packages/server-core/src/infrastructure/health/health.service.ts
// expect: boundaries/dependencies
import { AdminModule } from '../../modules/admin';
export const used = AdminModule;
