// lint-as: packages/server-core/test/integration/example.int.test.ts
// expect: boundaries/dependencies
import { AuditService } from '../../src/modules/audit/audit.service';
export const used = AuditService;
