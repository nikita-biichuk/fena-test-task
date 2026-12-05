// lint-as: packages/server-core/src/infrastructure/health/health.service.ts
// expect: pass
import { DatabaseService } from '../database';
export const used = DatabaseService;
