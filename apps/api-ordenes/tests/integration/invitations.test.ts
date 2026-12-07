import { randomBytes, createHash } from 'node:crypto';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { isolatedDatabase } from '../helpers/isolated-database';
import { schema } from '../../../../packages/database/src/client';
import { createAuth } from '../../src/auth/config';
import { acceptInvitation } from '../../src/auth/invitations';
import { consumeLimit, RateLimited } from '../../src/auth/rate-limit';
import { authRoutes } from '../../src/auth/routes';

let fixture: Awaited<ReturnType<typeof isolatedDatabase>>;
const options = { origin: 'http://localhost:3000', secret: randomBytes(32).toString('hex'), sendReset: vi.fn<(email:string,url:string)=>Promise<void>>().mockResolvedValue(undefined) };
const password = 'Synthetic-password-2026!';
beforeEach(async () => { fixture = await isolatedDatabase(); });
afterEach(async () => { await fixture?.close(); });
async function pending(expiresAt = new Date(Date.now() + 60000)) {
  const auth = createAuth(fixture.db, options);
  const created = await auth.api.createUser({ body: { name: 'Pending', email: 'pending@example.test', password } });
  await fixture.db.insert(schema.profile).values({ userId: created.user.id });
  const token = randomBytes(32).toString('hex');
  await fixture.db.insert(schema.invitation).values({ userId: created.user.id, tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt });
  return { auth, token };
}
it('blocks pending login and accepts an invitation exactly once under concurrency', async () => {
  const { auth, token } = await pending();
  await expect(auth.api.signInEmail({ body: { email: 'pending@example.test', password } })).rejects.toBeDefined();
  const results = await Promise.allSettled([acceptInvitation(fixture.db, token, password, options), acceptInvitation(fixture.db, token, password, options)]);
  expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
  expect(await fixture.db.select().from(schema.profile)).toMatchObject([{ status: 'active' }]);
  expect(await fixture.db.select().from(schema.invitation)).toMatchObject([{ state: 'consumed' }]);
  await expect(auth.api.signInEmail({ body: { email: 'pending@example.test', password } })).resolves.toHaveProperty('user.email', 'pending@example.test');
});
it('rolls back password and activation after a database failure and permits retry', async () => {
  const { token } = await pending();
  const original = (await fixture.db.select().from(schema.account))[0]!.password;
  await fixture.pool.query("CREATE FUNCTION fail_activation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected activation failure'; END $$");
  await fixture.pool.query('CREATE TRIGGER fail_activation BEFORE UPDATE ON user_profile FOR EACH ROW EXECUTE FUNCTION fail_activation()');
  await expect(acceptInvitation(fixture.db, token, password + 'new', options)).rejects.toBeDefined();
  expect((await fixture.db.select().from(schema.account))[0]!.password).toBe(original);
  expect(await fixture.db.select().from(schema.invitation)).toMatchObject([{ state: 'pending' }]);
  await fixture.pool.query('DROP TRIGGER fail_activation ON user_profile');
  await expect(acceptInvitation(fixture.db, token, password + 'new', options)).resolves.toHaveProperty('status', 'active');
});
it('rejects expired tokens without changing pending status', async () => {
  const { token } = await pending(new Date(Date.now() - 1000));
  await expect(acceptInvitation(fixture.db, token, password, options)).rejects.toThrow('Invalid invitation');
  expect(await fixture.db.select().from(schema.profile)).toMatchObject([{ status: 'pending' }]);
});
it('enforces persistent atomic limits across concurrent requests without storing identifiers', async () => {
  const results = await Promise.allSettled(Array.from({ length: 8 }, () => consumeLimit(fixture.db, options.secret, 'private@example.test', 3, 3600)));
  expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(3);
  for (const result of results) if (result.status === 'rejected') expect(result.reason).toBeInstanceOf(RateLimited);
  const counters = await fixture.db.select().from(schema.securityCounter);
  expect(counters).toHaveLength(1);
  expect(counters[0]!.keyHash).toMatch(/^[a-f0-9]{64}$/);
});
it('distinguishes unavailable persistence from invalid invitations without exposing internals', async () => {
  const { auth, token } = await pending();
  const app = authRoutes(fixture.db, auth, { ...options, securitySecret: options.secret });
  await fixture.pool.query('ALTER TABLE invitation RENAME TO unavailable_invitation');
  const response = await app.request('/api/v1/invitations/accept', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, password }) });
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ error: { code: 'SERVICE_UNAVAILABLE' } });
});
it('rejects malformed authentication bodies before calling Better Auth', async () => {
  const app = authRoutes(fixture.db, createAuth(fixture.db, options), { ...options, securitySecret: options.secret });
  for (const body of ['null', '[]', '"text"']) {
    const response = await app.request('/api/auth/sign-in/email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
    expect(response.status).toBe(400);
  }
});
it('uses identical recovery responses and permits only the supported callback redirect', async () => {
  const { auth, token } = await pending();
  await acceptInvitation(fixture.db, token, password, options);
  options.sendReset.mockClear();
  const app = authRoutes(fixture.db, auth, { ...options, securitySecret: options.secret });
  const replies = [];
  for (const email of ['pending@example.test', 'absent@example.test']) {
    const response = await app.request(options.origin + '/api/auth/request-password-reset', { method:'POST',headers:{'Content-Type':'application/json',origin:options.origin},body:JSON.stringify({email,redirectTo:options.origin+'/restablecer'}) });
    expect(response.status).toBe(200);
    replies.push(await response.json());
  }
  expect(replies[0]).toEqual(replies[1]);
  expect(options.sendReset).toHaveBeenCalledTimes(1);
  const callback = String(options.sendReset.mock.calls[0]?.[1]);
  const response = await app.request(callback);
  expect(response.status).toBe(302);
  expect(response.headers.get('location')).toContain(options.origin + '/restablecer?token=');
});
