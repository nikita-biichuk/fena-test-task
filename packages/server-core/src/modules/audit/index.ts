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
/** The before and after values of the fields that differ, as audit metadata `changes`. */
export { changesBetween } from './changes';
/** Where a request came from, for rate limits and the audit log. */
export type { RequestOrigin } from './request-origin';
/** The members of the Express request `originOf` reads. */
export type { OriginRequest } from './request-origin';
/** The origin (IP and user agent) of an HTTP request. */
export { originOf } from './request-origin';
/** The audit metadata for an origin, with the user agent cut short. */
export { originMetadata } from './request-origin';
