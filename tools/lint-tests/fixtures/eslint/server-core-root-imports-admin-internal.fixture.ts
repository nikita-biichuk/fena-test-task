// lint-as: packages/server-core/src/roots/extra.module.ts
// expect: boundaries/dependencies
import { DashboardService } from '../modules/admin/dashboard/dashboard.service';
export const used = DashboardService;
