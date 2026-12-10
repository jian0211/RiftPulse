import type { NextFunction, Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createCsrfOriginGuard,
  createRateLimiter,
  optionalAdminTokenGuard,
  securityHeaders,
} from '../server/middleware/security.ts';

function mockReqRes(overrides: {
  method?: string;
  headers?: Record<string, string>;
  ip?: string;
}) {
  const req = {
    method: overrides.method ?? 'GET',
    headers: overrides.headers ?? {},
    ip: overrides.ip ?? '127.0.0.1',
    socket: { remoteAddress: '127.0.0.1' },
  } as unknown as Request;

  const responseHeaders: Record<string, string> = {};
  let statusCode = 200;
  let body: unknown = null;

  const res = {
    setHeader(k: string, v: string) {
      responseHeaders[k.toLowerCase()] = v;
    },
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: unknown) {
      body = payload;
      return this;
    },
  } as unknown as Response;

  const next = vi.fn() as unknown as NextFunction;
  return {
    req,
    res,
    next,
    getStatus: () => statusCode,
    getBody: () => body,
    getHeader: (k: string) => responseHeaders[k.toLowerCase()],
  };
}

describe('security middleware', () => {
  afterEach(() => {
    delete process.env.ADMIN_API_TOKEN;
    delete process.env.ALLOWED_ORIGINS;
    delete process.env.APP_URL;
  });

  it('sets hardened HTTP security headers', () => {
    const ctx = mockReqRes({ method: 'GET' });
    securityHeaders(ctx.req, ctx.res, ctx.next);
    expect(ctx.getHeader('x-content-type-options')).toBe('nosniff');
    expect(ctx.getHeader('x-frame-options')).toBe('DENY');
    expect(ctx.getHeader('referrer-policy')).toBe('same-origin');
    expect(ctx.next).toHaveBeenCalledTimes(1);
  });

  it('blocks cross-origin POST and DNS-rebinding Host headers', () => {
    const guard = createCsrfOriginGuard(3000);

    // Cross-origin POST blocked
    const evilOrigin = mockReqRes({
      method: 'POST',
      headers: { host: 'localhost:3000', origin: 'https://evil.example' },
    });
    guard(evilOrigin.req, evilOrigin.res, evilOrigin.next);
    expect(evilOrigin.getStatus()).toBe(403);
    expect(evilOrigin.next).not.toHaveBeenCalled();

    // Null origin POST blocked
    const nullOrigin = mockReqRes({
      method: 'DELETE',
      headers: { host: '127.0.0.1:3000', origin: 'null' },
    });
    guard(nullOrigin.req, nullOrigin.res, nullOrigin.next);
    expect(nullOrigin.getStatus()).toBe(403);
    expect(nullOrigin.next).not.toHaveBeenCalled();

    // Invalid Host header blocked (DNS rebinding)
    const badHost = mockReqRes({
      method: 'PUT',
      headers: { host: 'rebind.attacker.test:3000', origin: 'http://localhost:3000' },
    });
    guard(badHost.req, badHost.res, badHost.next);
    expect(badHost.getStatus()).toBe(403);
    expect(badHost.next).not.toHaveBeenCalled();

    // Valid local origin allowed
    const good = mockReqRes({
      method: 'POST',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000' },
    });
    guard(good.req, good.res, good.next);
    expect(good.next).toHaveBeenCalledTimes(1);

    // Safe GET bypasses CSRF guard
    const safeGet = mockReqRes({
      method: 'GET',
      headers: { host: 'anything.local', origin: 'https://other.site' },
    });
    guard(safeGet.req, safeGet.res, safeGet.next);
    expect(safeGet.next).toHaveBeenCalledTimes(1);
  });

  it('enforces optional ADMIN_API_TOKEN only when configured', () => {
    const open = mockReqRes({ method: 'POST' });
    optionalAdminTokenGuard(open.req, open.res, open.next);
    expect(open.next).toHaveBeenCalledTimes(1);

    process.env.ADMIN_API_TOKEN = 'super-secret-token-123';

    const missing = mockReqRes({ method: 'POST' });
    optionalAdminTokenGuard(missing.req, missing.res, missing.next);
    expect(missing.getStatus()).toBe(401);
    expect(missing.next).not.toHaveBeenCalled();

    const wrong = mockReqRes({
      method: 'POST',
      headers: { 'x-admin-token': 'wrong-token' },
    });
    optionalAdminTokenGuard(wrong.req, wrong.res, wrong.next);
    expect(wrong.getStatus()).toBe(401);

    const valid = mockReqRes({
      method: 'POST',
      headers: { 'x-admin-token': 'super-secret-token-123' },
    });
    optionalAdminTokenGuard(valid.req, valid.res, valid.next);
    expect(valid.next).toHaveBeenCalledTimes(1);
  });

  it('enforces sliding window rate limit and sets Retry-After', () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      max: 2,
      keyPrefix: 'test-rl',
    });

    const r1 = mockReqRes({ method: 'POST', ip: '10.0.0.1' });
    limiter(r1.req, r1.res, r1.next);
    expect(r1.next).toHaveBeenCalledTimes(1);

    const r2 = mockReqRes({ method: 'POST', ip: '10.0.0.1' });
    limiter(r2.req, r2.res, r2.next);
    expect(r2.next).toHaveBeenCalledTimes(1);

    const r3 = mockReqRes({ method: 'POST', ip: '10.0.0.1' });
    limiter(r3.req, r3.res, r3.next);
    expect(r3.getStatus()).toBe(429);
    expect(Number(r3.getHeader('retry-after'))).toBeGreaterThanOrEqual(1);
    expect(r3.next).not.toHaveBeenCalled();
  });
});
