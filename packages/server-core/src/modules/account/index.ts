/** Account module: the logged in customer's own profile, Overview and deletion, and the edit and deletion the admin shares. */
export { AccountModule } from './account.module';
/** Edits a customer under one lock and one pending order rule, for the admin and for the customer. */
export { AccountEditService } from './account-edit.service';
/** Anonymises an account (customer or admin initiated), refusing while an order or refund is open. */
export { AccountDeletionService } from './account-deletion.service';
