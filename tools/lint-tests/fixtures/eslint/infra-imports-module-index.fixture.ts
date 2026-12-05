// lint-as: packages/server-core/src/infrastructure/health/health.service.ts
// expect: boundaries/dependencies
import { AuditService } from '../../modules/audit';
export const used = AuditService;
