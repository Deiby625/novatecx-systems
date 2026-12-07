import { randomBytes } from 'node:crypto';
import { Hono } from 'hono';
import { expect, it } from 'vitest';
import { clientAddress } from '../../src/http/proxy';
import { createApp } from '../../src/http/app';

it('ignores forged forwarding headers and accepts only authenticated proxy IPs', async () => {
  const secret = randomBytes(32).toString('hex');
  const app = new Hono();
  app.get('/', c => c.text(clientAddress(c, secret)));
  const headers = { 'x-forwarded-for': '192.0.2.1', 'x-real-ip': '192.0.2.1', 'x-novatecx-client-ip': '192.0.2.1' };
  expect(await (await app.request('/', { headers })).text()).toBe('unknown');
  expect(await (await app.request('/', { headers: { ...headers, 'x-novatecx-proxy-token': secret } })).text()).toBe('192.0.2.1');
  expect(await (await app.request('/', { headers: { ...headers, 'x-novatecx-client-ip': '192.0.2.1,192.0.2.2', 'x-novatecx-proxy-token': secret } })).text()).toBe('unknown');
});

it('rejects API requests bypassing the proxy and preserves the exact origin check', async () => {
  const secret = randomBytes(32).toString('hex');
  const app = createApp({ origin: 'https://dashboard.example.test', proxySecret: secret, checkDatabase: async () => {} });
  app.post('/api/probe', c => c.json({ ok: true }));
  expect((await app.request('/api/probe', { method: 'POST' })).status).toBe(403);
  const headers = { 'x-novatecx-proxy-token': secret, origin: 'https://evil.example.test' };
  expect((await app.request('/api/probe', { method: 'POST', headers })).status).toBe(403);
  headers.origin = 'https://dashboard.example.test';
  expect((await app.request('/api/probe', { method: 'POST', headers })).status).toBe(200);
  expect((await app.request('/health/ready')).status).toBe(200);
});
