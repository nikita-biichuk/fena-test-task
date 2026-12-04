// Public surface of the admins module.

/** Admins module. */
export { AdminsModule } from './admins.module';

/** Finds admins by email or ID. */
export { AdminsService } from './admins.service';

/** An admin as other modules see them. */
export type { Admin } from './admins.service';

/** Upserts the seed admin. */
export { seedAdmins } from './admins.seed';
