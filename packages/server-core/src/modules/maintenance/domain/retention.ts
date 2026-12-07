/** Sessions are kept this long after they expire or are revoked, so an investigation can still see them. */
export const SESSION_RETENTION_DAYS = 7;

/** A login token is useless once used or expired; a day is enough to explain "this link was used". */
export const LOGIN_TOKEN_RETENTION_DAYS = 1;

/** Long enough to answer "did I get my confirmation?", short enough not to keep message bodies forever. */
export const SENT_EMAIL_RETENTION_DAYS = 90;

/** A closed ticket keeps its text this long, so an admin can still reopen or answer it; a guest has no account to delete. */
export const CLOSED_TICKET_RETENTION_DAYS = 90;

export const MAINTENANCE_SWEEPER_INTERVAL_MS = 60 * 60 * 1000;

/** Small enough that one delete holds few locks and a short transaction. */
export const PURGE_BATCH_SIZE = 500;

/** Caps one run at 50 000 rows a table; a bigger backlog is finished by the next hourly run. */
export const PURGE_MAX_BATCHES = 100;
