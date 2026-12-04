// lint-as: packages/server-core/src/modules/orders/orders.service.ts
// expect: boundaries/dependencies
import { AuditService } from '../audit/audit.service';
export const used = AuditService;
