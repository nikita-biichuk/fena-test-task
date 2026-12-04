// Public surface of the refunds module.
/** Refunds module: the customer's request, the admin queue and decisions. Loaded by the api. */
export { RefundsModule } from './refunds.module';
/** Worker only submodule: the refund job and its sweeper. */
export { RefundsJobsModule } from './jobs/refunds-jobs.module';
/** The refund state changes without HTTP: the repository, the job scheduler and the processing service. */
export { RefundsCoreModule } from './refunds-core.module';
/** Everything a person does to a refund: request, approve, reject, simulate. */
export { RefundsService } from './refunds.service';
/** Runs an approved refund against the provider and records the result, and sweeps stuck ones. */
export { RefundProcessingService } from './refund-processing.service';
/** Puts the job that processes a refund on the queue. */
export { RefundJobScheduler } from './refund-job.scheduler';
/** What one processing run did. */
export type { RefundProcessResult } from './refund-processing.service';
/** The ID of the job of one attempt of one refund. */
export { refundJobId } from './domain/refund-timing';
