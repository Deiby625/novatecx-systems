import { timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { Context } from 'hono';
import { getConnInfo } from '@hono/node-server/conninfo';

export function trustedProxy(headers: Headers, secret?: string) {
  if (!secret) return false;
  const token = headers.get('x-novatecx-proxy-token') ?? '';
  const expected = Buffer.from(secret);
  const actual = Buffer.from(token);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function clientAddress(c: Context, proxySecret?: string) {
  if (trustedProxy(c.req.raw.headers, proxySecret)) {
    const address = c.req.header('x-novatecx-client-ip') ?? '';
    return isIP(address) ? address : 'unknown';
  }
  try { return getConnInfo(c).remote.address ?? 'unknown'; }
  catch { return 'unknown'; }
}
