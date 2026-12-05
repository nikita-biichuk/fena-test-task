/** `pending` and `queued` are in flight, `sent` and `failed` rest. */
export const OUTBOX_STATUSES = ['pending', 'queued', 'sent', 'failed'] as const;

export type OutboxStatus = (typeof OUTBOX_STATUSES)[number];
