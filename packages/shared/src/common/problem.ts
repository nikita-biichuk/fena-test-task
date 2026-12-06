import { z } from 'zod';

/** Stable machine readable error codes. Web and tests depend on these, so never rename one. */
export const ERROR_CODES = [
  'BAD_REQUEST',
  'VALIDATION_FAILED',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'ORIGIN_NOT_ALLOWED',
  'NOT_FOUND',
  'CONFLICT',
  'PAYLOAD_TOO_LARGE',
  'UNPROCESSABLE',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
  'DEPENDENCY_UNAVAILABLE',
  'TEMPLATE_INVALID',
  'INVALID_CURSOR',
] as const;

/** One of the stable error codes. */
export type ErrorCode = (typeof ERROR_CODES)[number];

/** One failed field of a validation error: a dotted path and a message. */
export const problemFieldErrorSchema = z.object({
  path: z.string(),
  message: z.string(),
});

/** RFC 9457 problem details, the one shape of every failed API response. */
export const problemDetailsSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int().min(400).max(599),
  detail: z.string(),
  code: z.string().min(1),
  instance: z.string().optional(),
  /** The order that blocks an account change (409 `CUSTOMER_HAS_PENDING_ORDER`), so the page can link it. */
  pendingOrderId: z.string().optional(),
  requestId: z.string().optional(),
  errors: z.array(problemFieldErrorSchema).optional(),
});

/** Type of a problem details body. */
export type ProblemDetails = z.infer<typeof problemDetailsSchema>;

/** Type of one failed field inside a validation problem. */
export type ProblemFieldError = z.infer<typeof problemFieldErrorSchema>;
