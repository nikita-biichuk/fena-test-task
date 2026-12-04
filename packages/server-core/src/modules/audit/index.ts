// Public surface of the audit module.
/** The audit log module. */
export { AuditModule } from './audit.module';
/** Writes audit rows and lists them by target. */
export { AuditService } from './audit.service';
/** Who caused an audited step. */
export type { AuditActor } from './audit.service';
/** What an audited step happened to. */
export type { AuditTarget } from './audit.service';
/** Input of `AuditService.record`. */
export type { AuditEntry } from './audit.service';
/** One audit row as services see it. */
export type { AuditRecord } from './audit.service';
