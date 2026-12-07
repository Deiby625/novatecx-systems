// Synthetic local fixture only; not an entry in the production bundle.
import { existsSync, writeFileSync, unlinkSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { serve } from '@hono/node-server';
import { isolatedDatabase } from './helpers/isolated-database';
import { schema } from '../../../packages/database/src/client';
import { createAuth } from '../src/auth/config';
import { createApp } from '../src/http/app';
import { authRoutes } from '../src/auth/routes';
import { profileRoutes } from '../src/modules/profile/routes';
import { usersRoutes } from '../src/modules/users/routes';
import { browser, totp } from './helpers/auth';

if (existsSync('.env')) process.loadEnvFile('.env');
process.env.NODE_ENV = 'test';
if (existsSync('.load-session.json')) throw new Error('An existing load fixture must be stopped before starting another');
const fixture = await isolatedDatabase(10);
try {
const options = { origin: 'http://localhost:5175', secret: randomBytes(32).toString('hex'), securitySecret: randomBytes(32).toString('hex'), encryptionKey: randomBytes(32).toString('hex'), sendReset: async () => {} };
const control = randomBytes(32).toString('hex');
const auth = createAuth(fixture.db, options);
const password = 'Synthetic-password-2026!';
const { user } = await auth.api.createUser({ body: { name: 'Load administrator', email: 'load@example.test', password } });
await fixture.db.insert(schema.profile).values({ userId: user.id, status: 'active', globalRole: 'admin' });
await fixture.pool.query(`INSERT INTO "user" (id,name,email) SELECT 'load-'||n, 'Persona '||lpad(n::text,5,'0'), 'person'||n||'@example.test' FROM generate_series(1,9999) n`);
await fixture.pool.query(`INSERT INTO user_profile(user_id,status) SELECT id,'pending' FROM "user" WHERE id LIKE 'load-%'`);
await fixture.pool.query('ANALYZE "user"; ANALYZE user_profile');
const app = createApp({ ...options, checkDatabase: async () => { await fixture.pool.query('SELECT 1'); } });
app.route('/', authRoutes(fixture.db, auth, options));
app.route('/', profileRoutes(fixture.db, auth));
app.route('/', usersRoutes(fixture.db, auth, options));
let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  await new Promise<void>(resolve => server.close(() => resolve()));
  await fixture.close();
  unlinkSync('.load-session.json');
}
app.post('/__load-stop', c => {
  if (c.req.header('x-load-control') !== control) return c.text('Forbidden', 403);
  setTimeout(() => { void shutdown(); }, 100);
  return c.text('Stopping');
});
const client = browser(app, options.origin);
if ((await client.request('/api/auth/sign-in/email', { email: user.email, password })).status !== 200) throw new Error('Load login failed');
const enrollment = await (await client.request('/api/auth/two-factor/enable', { password })).json();
if ((await client.request('/api/auth/two-factor/verify-totp', { code: totp(enrollment.totpURI) })).status !== 200) throw new Error('Load MFA failed');
writeFileSync('.load-session.json', JSON.stringify({ cookies: [...client.cookies], control }), { mode: 0o600 });
const server = serve({ fetch: app.fetch, port: 3002, hostname: '0.0.0.0' });
process.once('SIGINT', () => { void shutdown(); });
process.once('SIGTERM', () => { void shutdown(); });
console.log('Synthetic load fixture ready: 10,000 users, isolated schema, port 3002.');
} catch (error) {
  await fixture.close();
  if (existsSync('.load-session.json')) unlinkSync('.load-session.json');
  throw error;
}
