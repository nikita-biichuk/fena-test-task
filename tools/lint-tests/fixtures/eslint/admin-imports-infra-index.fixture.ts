// lint-as: packages/server-core/src/modules/admin/orders/admin-orders.service.ts
// expect: pass
import { DatabaseService } from '../../../infrastructure/database';
export const used = DatabaseService;
