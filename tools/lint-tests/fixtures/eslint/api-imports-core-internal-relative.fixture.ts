// lint-as: apps/api/src/extra.ts
// expect: boundaries/dependencies
import { StatusService } from '../../../packages/server-core/src/modules/status/status.service';
export const used = StatusService;
