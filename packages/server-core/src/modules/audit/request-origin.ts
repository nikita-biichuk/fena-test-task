/** The longest user agent kept in audit metadata. */
export const USER_AGENT_MAX_LENGTH = 200;

/** Where a request came from, for rate limits and the audit log. */
export interface RequestOrigin {
  ip?: string;
  userAgent?: string;
}

/** The members of the Express request `originOf` reads. */
export interface OriginRequest {
  ip?: string;
  headers: { 'user-agent'?: string };
}

/** The origin of an HTTP request: its IP and user agent, each only when present. */
export function originOf(request: OriginRequest): RequestOrigin {
  return {
    ...(request.ip ? { ip: request.ip } : {}),
    ...(request.headers['user-agent'] ? { userAgent: request.headers['user-agent'] } : {}),
  };
}

/** The audit metadata for an origin: the IP and the user agent cut to `USER_AGENT_MAX_LENGTH`. */
export function originMetadata(origin: RequestOrigin): { ip?: string; userAgent?: string } {
  return {
    ...(origin.ip ? { ip: origin.ip } : {}),
    ...(origin.userAgent ? { userAgent: origin.userAgent.slice(0, USER_AGENT_MAX_LENGTH) } : {}),
  };
}
