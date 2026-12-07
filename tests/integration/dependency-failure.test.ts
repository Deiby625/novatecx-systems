import { createServer } from 'node:net';
import { performance } from 'node:perf_hooks';
import { expect, it } from 'vitest';
import { createOptionalCache } from '../../apps/api-ordenes/src/cache/client';
import { createApp } from '../../apps/api-ordenes/src/http/app';
import { randomBytes, randomUUID } from 'node:crypto';
import pg from 'pg';
import { createDatabase, schema } from '../../packages/database/src/client';
import { assertTestDatabase } from '../helpers/database';
import { isolatedDatabase } from '../../apps/api-ordenes/tests/helpers/isolated-database';
import { createAuth } from '../../apps/api-ordenes/src/auth/config';
import { authRoutes } from '../../apps/api-ordenes/src/auth/routes';
import { profileRoutes } from '../../apps/api-ordenes/src/modules/profile/routes';
import { browser } from '../../apps/api-ordenes/tests/helpers/auth';
import { consumeLimit, RateLimited } from '../../apps/api-ordenes/src/auth/rate-limit';

it('does not require Redis configuration', async () => {
  const cache = createOptionalCache();
  expect(await cache.get('catalog:areas')).toBeNull();
  expect(await cache.set('catalog:areas', '[]', 60)).toBe(false);
  cache.close();
});

it('bounds a silent Redis connection and opens the circuit instead of queueing requests', async () => {
  const sockets = new Set<import('node:net').Socket>();
  let connections = 0;
  const server = createServer(socket => {
    connections++;
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing listener');
  let now = Date.now();
  const cache = createOptionalCache(`redis://127.0.0.1:${address.port}`, () => now);
  try {
    const start = performance.now();
    expect(await cache.get('catalog:areas')).toBeNull();
    expect(performance.now() - start).toBeLessThan(500);
    expect(cache.status()).toBe('open');
    expect(await cache.set('catalog:areas', '[]', 60)).toBe(false);
    await Promise.all(Array.from({ length: 20 }, () => cache.get('catalog:areas')));
    expect(connections).toBe(1);
    now += 30_000;
    await Promise.all(Array.from({ length: 20 }, () => cache.get('catalog:areas')));
    expect(connections).toBe(2);
    expect(cache.status()).toBe('open');
  } finally {
    cache.close();
    for (const socket of sockets) socket.destroy();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});

it('readiness depends only on PostgreSQL and liveness survives a database failure', async () => {
  let available = true;
  const app = createApp({ origin: 'http://localhost:5173', checkDatabase: async () => {
    if (!available) throw new Error('database unavailable');
  } });
  expect((await app.request('/health/ready')).status).toBe(200);
  available = false;
  expect((await app.request('/health/ready')).status).toBe(503);
  expect((await app.request('/health/live')).status).toBe(200);
});

it('reads real Redis with TTL and refuses protected keys and unbounded values', async () => {
  // Explicit loopback test target; never use a configured remote Redis here.
  const cache = createOptionalCache('redis://127.0.0.1:6379');
  const key = 'catalog:test:' + randomUUID();
  try {
    expect(await cache.set(key, 'reference', 1)).toBe(true);
    expect(await cache.get(key)).toBe('reference');
    expect(await cache.set('auth:session', 'forbidden', 10)).toBe(false);
    expect(await cache.set('users:all', 'forbidden', 10)).toBe(false);
    expect(await cache.set('publications:all', 'forbidden', 10)).toBe(false);
    expect(await cache.set(key, 'invalid', 301)).toBe(false);
    expect(await cache.set(key, 'a'.repeat(65_537), 1)).toBe(false);
    await new Promise(resolve => setTimeout(resolve, 1100));
    expect(await cache.get(key)).toBeNull();
  } finally { cache.close(); }
});

it('preserves sessions and rate limits across new API instances and database connections', async () => {
  const fixture = await isolatedDatabase();
  let restartedPool: pg.Pool | undefined;
  const options = { origin: 'http://localhost:3000', secret: randomBytes(32).toString('hex'), securitySecret: randomBytes(32).toString('hex'), sendReset: async () => {} };
  const mount = (db: typeof fixture.db) => {
    const auth = createAuth(db, options);
    const app = createApp({ ...options, checkDatabase: async () => {} });
    app.route('/', authRoutes(db, auth, options));
    app.route('/', profileRoutes(db, auth));
    return { auth, app };
  };
  try {
    const first = mount(fixture.db);
    const password = 'Synthetic-restart-password-2026!';
    const { user } = await first.auth.api.createUser({ body: { name: 'Restart', email: 'restart@example.test', password } });
    await fixture.db.insert(schema.profile).values({ userId: user.id, status: 'active', globalRole: 'none' });
    const client = browser(first.app);
    expect((await client.request('/api/auth/sign-in/email', { email: user.email, password })).status).toBe(200);
    const before = await (await client.request('/api/v1/me')).json();
    await consumeLimit(fixture.db, options.securitySecret, 'restart-limit', 1, 86400);
    const connection = new URL(assertTestDatabase(process.env));
    connection.searchParams.set('options', '-c search_path=' + fixture.namespace);
    const database = createDatabase(connection.toString());
    restartedPool = database.pool;
    const restartedDb = database.db;
    const restarted = mount(restartedDb);
    const nextClient = browser(restarted.app);
    for (const [key, value] of client.cookies) nextClient.cookies.set(key, value);
    const response = await nextClient.request('/api/v1/me');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(before);
    await expect(consumeLimit(restartedDb, options.securitySecret, 'restart-limit', 1, 86400)).rejects.toBeInstanceOf(RateLimited);
  } finally {
    await restartedPool?.end();
    await fixture.close();
  }
});
