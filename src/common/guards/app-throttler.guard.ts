import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * Client address used as the rate-limit key. The Node adapter hands over a raw request without
 * Express's `req.ip`, so fall back to the socket address.
 *
 * Behind a reverse proxy (Render, Railway, nginx...) the socket address is the proxy's, so every user would share
 * one limit. With `TRUST_PROXY=true` the first `X-Forwarded-For` entry is used instead. Leave it off when the API
 * is reachable directly: a client could then fake the header and dodge the limit.
 */
export function clientAddress(req: Record<string, any>, trustProxy = process.env.TRUST_PROXY === 'true'): string {
  if (trustProxy) {
    const forwarded = req.headers?.['x-forwarded-for'];
    const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.ip ?? req.socket?.remoteAddress ?? 'unknown';
}

@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, any>): Promise<string> {
    return clientAddress(req);
  }
}
