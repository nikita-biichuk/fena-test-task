// Public surface of the admin-accounts module (the admin identities: who may log in to the admin area).

/** Admin accounts module. */
export { AdminAccountsModule } from './admin-accounts.module';

/** Finds admins by email or ID. */
export { AdminAccountsService } from './admin-accounts.service';

/** An admin as other modules see them. */
export type { Admin } from './admin-accounts.service';

/** Upserts the seed admin. */
export { seedAdminAccounts } from './admin-accounts.seed';
