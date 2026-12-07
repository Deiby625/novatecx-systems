import { existsSync, mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { isolatedDatabase } from '../../apps/api-ordenes/tests/helpers/isolated-database';
import { createAuth } from '../../apps/api-ordenes/src/auth/config';
import { schema } from '../../packages/database/src/client';
import { queueMail } from '../../apps/api-ordenes/src/mail/worker';

if (existsSync('.env')) process.loadEnvFile('.env');
process.env.NODE_ENV = 'test';
const fixture = await isolatedDatabase();
const id = 'novatecx-smoke-' + randomUUID().slice(0, 8);
const directory = mkdtempSync(join(tmpdir(), id));
const envFile = join(directory, 'runtime.env');
const origin = 'https://localhost:18080';
const secret = randomBytes(32).toString('hex');
const encryptionKey = randomBytes(32).toString('hex');
const proxySecret = randomBytes(32).toString('hex');
const password = 'Synthetic-container-password-2026!';
const options = { origin, secret, production: true, sendReset: async () => {} };
const auth = createAuth(fixture.db, options);
const created: string[] = [];
let network = false;
function docker(args: string[]) { return execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 }).trim(); }
async function until(check: () => Promise<boolean>) {
  for (let attempt = 0; attempt < 40; attempt++) {
    try { if (await check()) return; } catch { /* Startup polling. */ }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw new Error('Container smoke deadline exceeded');
}
try {
  const { user } = await auth.api.createUser({ body: { name: 'Smoke', email: 'smoke@example.test', password } });
  await fixture.db.insert(schema.profile).values({ userId: user.id, status: 'active', globalRole: 'none' });
  const connection = new URL(process.env.TEST_DATABASE_URL!);
  connection.hostname = 'host.docker.internal';
  connection.searchParams.set('options', '-c search_path=' + fixture.namespace);
  writeFileSync(envFile, Object.entries({ NODE_ENV: 'production', PORT: '3000', HOST: '::', APP_ORIGIN: origin, DATABASE_URL: connection.toString(), BETTER_AUTH_SECRET: secret, SECURITY_KEY_SECRET: randomBytes(32).toString('hex'), OUTBOX_ENCRYPTION_KEY: encryptionKey, PROXY_SHARED_SECRET: proxySecret, SMTP_HOST: 'host.docker.internal', SMTP_PORT: '1025', SMTP_FROM: 'smoke@novatecx.test' }).map(([key, value]) => key + '=' + value).join('\n'), { mode: 0o600 });
  docker(['network', 'create', id]); network = true;
  docker(['run', '-d', '--name', id + '-api', '--network', id, '--network-alias', 'api', '--env-file', envFile, 'novatecx-api:local']); created.push(id + '-api');
  docker(['run', '-d', '--name', id + '-worker', '--network', id, '--env-file', envFile, 'novatecx-api:local', 'node', 'dist/worker.js']); created.push(id + '-worker');
  docker(['run', '-d', '--name', id + '-web', '--network', id, '--env-file', envFile, '-e', 'PORT=8080', '-e', 'API_UPSTREAM=http://api:3000', '-e', 'PUBLIC_SCHEME=https', '-p', '127.0.0.1:18080:8080', 'novatecx-web:local']); created.push(id + '-web');
  await until(async () => (await fetch('http://127.0.0.1:18080/api/v1/me')).status === 401);
  for (const name of created) assert.notEqual(docker(['exec', name, 'id', '-u']), '0');
  const request = (path: string, init: RequestInit = {}) => fetch('http://127.0.0.1:18080' + path, init);
  assert.equal((await request('/')).status, 200);
  const oversized = await request('/api/auth/sign-in/email', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ padding: 'x'.repeat(256 * 1024) }) });
  assert.equal(oversized.status, 413);
  assert.equal(oversized.headers.get('cache-control'), 'no-store');
  assert.equal((await oversized.json()).error.code, 'PAYLOAD_TOO_LARGE');
  const login = await request('/api/auth/sign-in/email', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ email: user.email, password }) });
  assert.equal(login.status, 200);
  assert.equal(login.headers.get('cache-control'), 'no-store');
  const cookies = login.headers.getSetCookie();
  const sessionCookie = cookies.find(value => value.startsWith('__Secure-better-auth.session_token='));
  assert.ok(sessionCookie?.includes('HttpOnly') && sessionCookie.includes('Secure') && sessionCookie.includes('SameSite=Lax'));
  const cookie = cookies.map(value => value.split(';')[0]).join('; ');
  assert.equal((await request('/api/v1/me', { headers: { cookie } })).status, 200);
  assert.equal((await request('/api/auth/sign-out', { method: 'POST', headers: { origin: 'https://evil.example.test', cookie, 'content-type': 'application/json' }, body: '{}' })).status, 403);
  docker(['restart', id + '-api']);
  await until(async () => (await request('/api/v1/me', { headers: { cookie } })).status === 200);
  // Successful login does not consume failures; spoofed forwarding headers cannot evade five failures.
  let lastStatus = 0;
  for (let i = 0; i < 6; i++) {
    lastStatus = (await request('/api/auth/sign-in/email', { method: 'POST', headers: { origin, 'content-type': 'application/json', 'x-forwarded-for': '192.0.2.' + (i + 1), 'x-novatecx-client-ip': '192.0.2.' + (i + 1), 'x-novatecx-proxy-token': 'forged' }, body: JSON.stringify({ email: user.email, password: 'wrong-password' }) })).status;
    assert.equal(lastStatus, i < 5 ? 401 : 429);
  }
  assert.equal(lastStatus, 429);
  await queueMail(fixture.db, encryptionKey, 'synthetic-smoke@example.test', 'Local smoke test', 'Synthetic message to local Mailpit only', new Date(Date.now() + 60_000));
  await until(async () => Number((await fixture.pool.query("SELECT count(*) FROM mail_outbox WHERE state='sent'")).rows[0].count) === 1);
  console.log('Container smoke passed: non-root API/web/worker, proxy, 413 JSON/no-store, secure cookie attributes, origin rejection, unspoofable IP bucket, API restart session and Mailpit delivery. TLS browser validation is separate.');
} finally {
  for (const name of created.reverse()) docker(['rm', '-f', name]);
  if (network) docker(['network', 'rm', id]);
  if (existsSync(envFile)) unlinkSync(envFile);
  rmdirSync(directory);
  await fixture.close();
}
