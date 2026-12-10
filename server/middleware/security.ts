import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { getAdminApiToken, getAllowedHosts, getAllowedOrigins } from '../config/env.ts';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
}

export function createCsrfOriginGuard(port: number) {
  return function csrfOriginGuard(req: Request, res: Response, next: NextFunction): void {
    if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
      next();
      return;
    }

    const allowedHosts = getAllowedHosts(port);
    const hostHeader = String(req.headers.host || '').trim().toLowerCase();
    if (hostHeader && !allowedHosts.has(hostHeader)) {
      res.status(403).json({
        code: 'INVALID_HOST',
        error: '허용되지 않은 Host 헤더에서의 요청입니다.',
      });
      return;
    }

    const allowedOrigins = getAllowedOrigins(port);
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    const refererHeader = typeof req.headers.referer === 'string' ? req.headers.referer.trim() : '';

    if (originHeader) {
      if (originHeader === 'null' || !allowedOrigins.has(originHeader)) {
        res.status(403).json({
          code: 'CSRF_ORIGIN_BLOCKED',
          error: '허용되지 않은 Origin에서의 상태 변경 요청이 차단되었습니다.',
        });
        return;
      }
    } else if (refererHeader) {
      try {
        const refOrigin = new URL(refererHeader).origin;
        if (!allowedOrigins.has(refOrigin)) {
          res.status(403).json({
            code: 'CSRF_REFERER_BLOCKED',
            error: '허용되지 않은 Referer에서의 상태 변경 요청이 차단되었습니다.',
          });
          return;
        }
      } catch {
        res.status(403).json({
          code: 'CSRF_REFERER_INVALID',
          error: '유효하지 않은 Referer 헤더입니다.',
        });
        return;
      }
    }

    next();
  };
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function optionalAdminTokenGuard(req: Request, res: Response, next: NextFunction): void {
  if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }

  const configuredToken = getAdminApiToken();
  if (!configuredToken) {
    next();
    return;
  }

  const supplied =
    typeof req.headers['x-admin-token'] === 'string'
      ? req.headers['x-admin-token'].trim()
      : '';

  if (!supplied || !constantTimeEquals(supplied, configuredToken)) {
    res.status(401).json({
      code: 'ADMIN_TOKEN_REQUIRED',
      error: '관리자 인증 토큰(X-Admin-Token)이 누락되었거나 일치하지 않습니다.',
    });
    return;
  }

  next();
}

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  keyPrefix: string;
  message?: string;
}

export function createRateLimiter(options: RateLimiterOptions) {
  const buckets = new Map<string, number[]>();

  const cleanupTimer = setInterval(() => {
    const cutoff = Date.now() - options.windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, fresh);
      }
    }
  }, Math.max(options.windowMs, 30_000));
  cleanupTimer.unref();

  return function rateLimitMiddleware(req: Request, res: Response, next: NextFunction): void {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.keyPrefix}:${clientIp}`;
    const now = Date.now();
    const cutoff = now - options.windowMs;

    const existing = buckets.get(key) ?? [];
    const recent = existing.filter((t) => t > cutoff);

    if (recent.length >= options.max) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        code: 'RATE_LIMITED',
        error:
          options.message ||
          `요청이 너무 많습니다. ${retryAfterSec}초 후 다시 시도해 주세요.`,
      });
      return;
    }

    recent.push(now);
    buckets.set(key, recent);
    next();
  };
}
