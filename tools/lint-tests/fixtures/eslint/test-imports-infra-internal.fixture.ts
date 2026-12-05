// lint-as: packages/server-core/test/integration/example.int.test.ts
// expect: boundaries/dependencies
import { DatabaseService } from '../../src/infrastructure/database/database.service';
export const used = DatabaseService;
