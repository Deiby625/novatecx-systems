import { randomBytes } from 'node:crypto';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { isolatedDatabase } from '../helpers/isolated-database';
import { browser } from '../helpers/auth';
import { createDatabase, schema } from '../../../../packages/database/src/client';
import { createAuth } from '../../src/auth/config';
import { authRoutes } from '../../src/auth/routes';
import { profileRoutes } from '../../src/modules/profile/routes';
import { createApp } from '../../src/http/app';
import { limitLoginFailures, RateLimited } from '../../src/auth/rate-limit';
import { assertTestDatabase } from '../../../../tests/helpers/database';

let fixture: Awaited<ReturnType<typeof isolatedDatabase>>;
let resetUrl = '';
const password = 'Synthetic-security-password-2026!';
const options = { origin: 'http://localhost:3000', secret: randomBytes(32).toString('hex'), securitySecret: randomBytes(32).toString('hex'), sendReset: async (_email: string, url: string) => { resetUrl = url; } };
function mount(db: typeof fixture.db) {
  const auth = createAuth(db, options);
  const app = createApp({ ...options, checkDatabase: async () => {} });
  app.route('/', authRoutes(db, auth, options));
  app.route('/', profileRoutes(db, auth));
  return { app, auth };
}
beforeEach(async () => { fixture = await isolatedDatabase(); resetUrl = ''; });
afterEach(async () => { await fixture.close(); });
async function setup() {
  const { app, auth } = mount(fixture.db);
  const { user } = await auth.api.createUser({ body: { name: 'Security', email: 'security@example.test', password } });
  await fixture.db.insert(schema.profile).values({ userId: user.id, status: 'active' });
  return { app, auth, user, client: browser(app) };
}

it('does not charge successful logins against the five-failure budget', async () => {
  const { client } = await setup();
  for (let i = 0; i < 7; i++) expect((await client.request('/api/auth/sign-in/email', { email: 'security@example.test', password })).status).toBe(200);
  for (let i = 0; i < 5; i++) {
    expect((await client.request('/api/auth/sign-in/email', { email: 'security@example.test', password: 'incorrect-password' })).status).toBe(401);
    if (i === 2) expect((await client.request('/api/auth/sign-in/email', { email: 'security@example.test', password })).status).toBe(200);
  }
  const blocked = await client.request('/api/auth/sign-in/email', { email: 'security@example.test', password });
  expect(blocked.status).toBe(429);
  expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
});

it('bounds concurrent failed logins atomically across instances', async () => {
  const { app } = await setup();
  const other = mount(fixture.db).app;
  const replies = await Promise.all(Array.from({ length: 9 }, (_, i) => browser(i % 2 ? app : other).request('/api/auth/sign-in/email', { email: 'security@example.test', password: 'incorrect-password' })));
  expect(replies.filter(r => r.status === 401)).toHaveLength(5);
  expect(replies.filter(r => r.status === 429)).toHaveLength(4);
});

it('consumes a reset once under concurrency and revokes every old session', async () => {
  const { app, client } = await setup();
  const second = browser(app);
  for (const session of [client, second]) expect((await session.request('/api/auth/sign-in/email', { email: 'security@example.test', password })).status).toBe(200);
  expect((await client.request('/api/auth/request-password-reset', { email: 'security@example.test' })).status).toBe(200);
  const token = new URL(resetUrl).pathname.split('/').at(-1)!;
  const results = await Promise.all([client, second].map(session => session.request('/api/auth/reset-password', { token, newPassword: password + '-new' })));
  expect(results.map(r => r.status).sort()).toEqual([200, 400]);
  for (const session of [client, second]) expect((await session.request('/api/v1/me')).status).toBe(401);
  expect((await client.request('/api/auth/reset-password', { token, newPassword: password })).status).toBe(400);
  expect((await client.request('/api/auth/sign-in/email', { email: 'security@example.test', password })).status).toBe(401);
  expect((await client.request('/api/auth/sign-in/email', { email: 'security@example.test', password: password + '-new' })).status).toBe(200);
});

it('rejects expired reset tokens and reusing a signed-out cookie', async () => {
  const { app, client } = await setup();
  await client.request('/api/auth/sign-in/email', { email: 'security@example.test', password });
  const cookie = [...client.cookies].map(([key, value]) => key + '=' + value).join('; ');
  expect((await client.request('/api/auth/sign-out', {})).status).toBe(200);
  expect((await app.request('/api/v1/me', { headers: { cookie } })).status).toBe(401);
  await client.request('/api/auth/request-password-reset', { email: 'security@example.test' });
  const token = new URL(resetUrl).pathname.split('/').at(-1)!;
  await fixture.pool.query("UPDATE verification SET expires_at=now()-interval '1 minute'");
  expect((await client.request('/api/auth/reset-password', { token, newPassword: password + '-new' })).status).toBe(400);
  expect((await client.request('/api/auth/sign-in/email', { email: 'security@example.test', password })).status).toBe(200);
});

it('returns sanitized 503 for protected reads when PostgreSQL cannot be reached', async () => {
  const { client } = await setup();
  await client.request('/api/auth/sign-in/email', { email: 'security@example.test', password });
  const cookie = [...client.cookies].map(([key, value]) => key + '=' + value).join('; ');
  const unavailable = createDatabase('postgresql://fixture:unprinted@127.0.0.1:1/novatecx_test');
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const { app } = mount(unavailable.db);
    const response = await app.request('/api/v1/me', { headers: { cookie } });
    expect(response.status).toBe(503);
    expect(await response.text()).not.toMatch(/unprinted|SELECT|ECONNREFUSED|stack/i);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(JSON.stringify(logged.mock.calls)).not.toMatch(/unprinted|SELECT|params|session_token/i);
    expect((await browser(app).request('/api/auth/sign-in/email', { email: 'security@example.test', password })).status).toBe(503);
  } finally { logged.mockRestore(); await unavailable.pool.end(); }
});

it('shares the 50-failure IP budget across emails, refunds dependency errors and expires the window', async () => {
  const clock = vi.spyOn(Date, 'now');
  const now = Date.now();
  clock.mockReturnValue(now);
  try {
    const run = (email: string, verify = async () => new Response(null, { status: 401 })) => limitLoginFailures(fixture.db, options.secret, '192.0.2.5', email, verify);
    for (let i = 0; i < 6; i++) await expect(run('transient@example.test', async () => { throw new Error('Unavailable'); })).rejects.toThrow('Unavailable');
    for (let i = 0; i < 6; i++) expect((await run('transient@example.test', async () => new Response(null, { status: 503 }))).status).toBe(503);
    for (let i = 0; i < 50; i++) expect((await run(`user${i}@example.test`)).status).toBe(401);
    await expect(run('another@example.test')).rejects.toBeInstanceOf(RateLimited);
    clock.mockReturnValue(now + 900_000);
    expect((await run('another@example.test')).status).toBe(401);
    const counters = await fixture.db.select().from(schema.securityCounter);
    expect(counters.every(row => /^[a-f0-9]{64}$/.test(row.keyHash))).toBe(true);
  } finally { clock.mockRestore(); }
});

it('does not commit profile changes or audit records when persistence fails mid-write', async () => {
  const { client, user } = await setup();
  await client.request('/api/auth/sign-in/email', { email: user.email, password });
  await fixture.pool.query("CREATE FUNCTION fail_audit_dependency() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic outage' USING ERRCODE='08006'; END $$");
  await fixture.pool.query('CREATE TRIGGER fail_audit BEFORE INSERT ON audit_event FOR EACH ROW EXECUTE FUNCTION fail_audit_dependency()');
  const failed = await client.request('/api/v1/me', { name: 'Must roll back', version: 1 }, 'PATCH');
  expect(failed.status).toBe(503);
  expect((await fixture.db.select().from(schema.user))[0]!.name).toBe('Security');
  expect(await fixture.db.select().from(schema.auditEvent)).toHaveLength(0);
  await fixture.pool.query('DROP TRIGGER fail_audit ON audit_event');
  expect((await client.request('/api/v1/me', { name: 'Recovered', version: 1 }, 'PATCH')).status).toBe(200);
});

it('handles an idle PostgreSQL disconnect and opens a replacement connection', async () => {
  const database = createDatabase(assertTestDatabase(process.env));
  try {
    expect(database.pool.listenerCount('error')).toBeGreaterThan(0);
    const pid = Number((await database.pool.query('SELECT pg_backend_pid() AS pid')).rows[0].pid);
    const disconnected = new Promise<void>(resolve => database.pool.once('error', () => resolve()));
    await fixture.pool.query('SELECT pg_terminate_backend($1)', [pid]);
    await disconnected;
    expect((await database.pool.query('SELECT 1 AS value')).rows[0].value).toBe(1);
  } finally { await database.pool.end(); }
});
