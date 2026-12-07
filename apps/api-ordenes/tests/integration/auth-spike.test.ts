import { randomBytes, randomUUID } from 'node:crypto';
import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { drizzle } from 'drizzle-orm/node-postgres';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { sql } from 'drizzle-orm';
import { betterAuth } from 'better-auth';
import { admin, twoFactor } from 'better-auth/plugins';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { Hono } from 'hono';
import pg from 'pg';
import * as schema from '../../../../packages/database/src/schema/auth';
import { assertTestDatabase } from '../../../../tests/helpers/database';

const password = 'Synthetic-test-password-2026!';
let pool: pg.Pool;
let database: ReturnType<typeof drizzle<typeof schema>>;
let namespace: string;
let root: pg.Pool;
const secret = randomBytes(32).toString('hex');

function createAuth(db: Parameters<typeof drizzleAdapter>[0], captureReset?: (token: string) => void) {
  return betterAuth({
    baseURL: 'http://localhost:3000', secret,
    database: drizzleAdapter(db, { provider: 'pg', schema, transaction: true }),
    emailAndPassword: {
      enabled: true, disableSignUp: true, minPasswordLength: 12,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ token }) => { captureReset?.(token); },
    },
    session: { cookieCache: { enabled: false } },
    plugins: [admin(), twoFactor()],
  });
}

beforeEach(async () => {
  const connectionString = assertTestDatabase(process.env);
  namespace = 'spike_' + randomUUID().replaceAll('-', '');
  root = new pg.Pool({ connectionString, max: 1 });
  await root.query('CREATE SCHEMA "' + namespace + '"');
  pool = new pg.Pool({ connectionString, max: 4, options: '-c search_path=' + namespace });
  database = drizzle(pool, { schema });
  // Drizzle emits explicit public FK references; relocate only this isolated test schema.
  for (const migration of readMigrationFiles({ migrationsFolder: 'packages/database/migrations' })) {
    for (const statement of migration.sql) await pool.query(statement.replaceAll('"public".', '"' + namespace + '".'));
  }
  await pool.query('CREATE TABLE spike_invitation (id text PRIMARY KEY, user_id text NOT NULL, consumed boolean NOT NULL DEFAULT false, active boolean NOT NULL DEFAULT false)');
}, 20000);

afterEach(async () => {
  if (pool) await pool.end();
  if (root) {
    // Only the fresh, randomly generated namespace in the guarded local TEST database.
    if (/^spike_[a-f0-9]{32}$/.test(namespace)) await root.query('DROP SCHEMA "' + namespace + '" CASCADE');
    await root.end();
  }
});

async function acceptInvitation(id: string, fail = false) {
  return database.transaction(async tx => {
    const rows = await tx.execute(sql`SELECT * FROM spike_invitation WHERE id = ${id} FOR UPDATE`);
    const invitation = rows.rows[0];
    if (!invitation || invitation.consumed) throw new Error('Invitation unavailable');
    let resetToken = '';
    const auth = createAuth(tx, token => { resetToken = token; });
    const users = await tx.select().from(schema.user);
    const user = users.find(user => user.id === invitation.user_id);
    if (!user) throw new Error('Missing pending identity');
    await auth.api.requestPasswordReset({ body: { email: user.email } });
    if (!resetToken) throw new Error('Reset token not issued');
    await auth.api.resetPassword({ body: { token: resetToken, newPassword: password } });
    if (fail) throw new Error('Injected failure before activation');
    await tx.execute(sql`UPDATE spike_invitation SET consumed=true, active=true WHERE id=${id}`);
  });
}

describe('Better Auth 1.7.29 PostgreSQL integration spike', () => {
  it('mounts in Hono and rejects public signup', async () => {
    const auth = createAuth(database);
    const app = new Hono();
    app.on(['GET', 'POST'], '/api/auth/*', c => auth.handler(c.req.raw));
    const response = await app.request('/api/auth/sign-up/email', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000' },
      body: JSON.stringify({ email: 'blocked@example.test', name: 'Blocked', password }),
    });
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(await database.select().from(schema.user)).toHaveLength(0);
  });

  it('rolls back supported createUser including credential when outer transaction fails', async () => {
    await expect(database.transaction(async tx => {
      await createAuth(tx).api.createUser({ body: { name: 'Rollback', email: 'rollback@example.test', password } });
      throw new Error('Injected');
    })).rejects.toThrow('Injected');
    expect(await database.select().from(schema.user)).toHaveLength(0);
    expect(await database.select().from(schema.account)).toHaveLength(0);
  });

  it('keeps pending activation intact after failure, supports retry and consumes only once concurrently', async () => {
    const auth = createAuth(database);
    const created = await auth.api.createUser({ body: { name: 'Pending', email: 'pending@example.test', password: randomBytes(32).toString('hex') } });
    await pool.query('INSERT INTO spike_invitation(id,user_id) VALUES($1,$2)', ['invite', created.user.id]);
    const original = (await database.select().from(schema.account))[0]?.password;
    await expect(acceptInvitation('invite', true)).rejects.toThrow('Injected failure');
    expect((await database.select().from(schema.account))[0]?.password).toBe(original);
    expect((await pool.query('SELECT active FROM spike_invitation')).rows[0].active).toBe(false);
    const results = await Promise.allSettled([acceptInvitation('invite'), acceptInvitation('invite')]);
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect((await pool.query('SELECT active,consumed FROM spike_invitation')).rows[0]).toEqual({ active: true, consumed: true });
    expect(await database.select().from(schema.user)).toHaveLength(1);
    expect(await database.select().from(schema.account)).toHaveLength(1);
    await expect(auth.api.signInEmail({ body: { email: 'pending@example.test', password } })).resolves.toHaveProperty('user.id', created.user.id);
  });

  it('revokes persisted session without cookie-cache delay and supports MFA enrollment', async () => {
    const auth = createAuth(database);
    await auth.api.createUser({ body: { name: 'MFA', email: 'mfa@example.test', password } });
    const response = await auth.api.signInEmail({ body: { email: 'mfa@example.test', password }, asResponse: true });
    const cookie = response.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
    const headers = new Headers({ cookie, origin: 'http://localhost:3000' });
    expect(await auth.api.getSession({ headers })).not.toBeNull();
    const enrollment = await auth.api.enableTwoFactor({ headers, body: { password } });
    expect(enrollment.totpURI).toMatch(/^otpauth:\/\/totp\//);
    expect(enrollment.backupCodes.length).toBeGreaterThan(0);
    await expect(auth.api.verifyTOTP({ headers, body: { code: 'not-a-code' } })).rejects.toBeDefined();
    await database.delete(schema.session);
    expect(await auth.api.getSession({ headers })).toBeNull();
  });
});

