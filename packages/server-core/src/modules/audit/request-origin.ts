const USER_AGENT_MAX_LENGTH = 200;

export interface RequestOrigin {
  ip?: string;
  userAgent?: string;
}

export interface OriginRequest {
  ip?: string;
  headers: { 'user-agent'?: string };
}

export function originOf(request: OriginRequest): RequestOrigin {
  return {
    ...(request.ip ? { ip: request.ip } : {}),
    ...(request.headers['user-agent'] ? { userAgent: request.headers['user-agent'] } : {}),
  };
}

export function originMetadata(origin: RequestOrigin): { ip?: string; userAgent?: string } {
  return {
    ...(origin.ip ? { ip: origin.ip } : {}),
    ...(origin.userAgent ? { userAgent: origin.userAgent.slice(0, USER_AGENT_MAX_LENGTH) } : {}),
  };
}
