// lint-as: packages/server-core/src/modules/orders/orders.service.ts
// expect: boundaries/dependencies
import { DatabaseService } from '../../infrastructure/database/database.service';
export const used = DatabaseService;
