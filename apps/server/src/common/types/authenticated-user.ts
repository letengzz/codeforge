import type { Request } from 'express';

/**
 * 认证通过后挂载到 request.user 上的当前用户信息。
 */
export interface AuthenticatedUser {
  id: string;
  username: string;
  nickname: string | null;
  email: string;
  sessionId: string;
}

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
}

/**
 * 审计日志所需的操作者上下文。
 */
export interface ActorContext {
  actorId: string;
  meta?: RequestMeta;
}

/**
 * 提取审计日志所需的请求元信息，避免把敏感请求头写入日志。
 */
export function getRequestMeta(request: Request): RequestMeta {
  const userAgent = request.headers['user-agent'];
  const meta: RequestMeta = {};
  if (request.ip) meta.ip = request.ip.slice(0, 64);
  if (typeof userAgent === 'string' && userAgent.length > 0) {
    meta.userAgent = userAgent.slice(0, 500);
  }
  return meta;
}
