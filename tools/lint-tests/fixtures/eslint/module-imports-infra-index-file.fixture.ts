// lint-as: packages/server-core/src/modules/orders/orders.service.ts
// expect: pass
import { DatabaseService } from '../../infrastructure/database/index';
export const used = DatabaseService;
