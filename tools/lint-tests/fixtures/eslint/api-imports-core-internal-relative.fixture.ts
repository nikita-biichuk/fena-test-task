// lint-as: apps/api/src/extra.ts
// expect: boundaries/dependencies
import { AuditService } from '../../../packages/server-core/src/modules/audit/audit.service';
export const used = AuditService;
