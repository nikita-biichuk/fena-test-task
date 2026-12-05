// lint-as: packages/server-core/src/infrastructure/health/health.service.ts
// expect: boundaries/dependencies
import { DatabaseService } from '../database/database.service';
export const used = DatabaseService;
