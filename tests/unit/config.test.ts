import { describe, expect, it } from 'vitest';
import { parseEnv } from '../../apps/api-ordenes/src/config/env';
import { assertTestDatabase } from '../helpers/database';

const valid = {
  DATABASE_URL: 'postgresql://app:local@localhost/novatecx',
  APP_ORIGIN: 'http://localhost:5173',
  BETTER_AUTH_SECRET: 'a'.repeat(40), OUTBOX_ENCRYPTION_KEY: 'b'.repeat(64),
  SECURITY_KEY_SECRET: 'c'.repeat(40), SMTP_HOST: 'localhost', SMTP_FROM: 'dev@novatecx.test',
};
describe('configuration safety', () => {
  it('accepts development with optional Redis absent', () => expect(parseEnv(valid).PORT).toBe(3000));
  it('requires HTTPS in production', () => expect(() => parseEnv({ ...valid, NODE_ENV: 'production' })).toThrow('APP_ORIGIN'));
  it('rejects identical runtime and migration URLs', () => expect(() => parseEnv({ ...valid, MIGRATION_DATABASE_URL: valid.DATABASE_URL })).toThrow('DATABASE_URL'));
  it('never includes invalid secrets in configuration errors', () => {
    try { parseEnv({ ...valid, BETTER_AUTH_SECRET: 'private-value' }); }
    catch (error) { expect(String(error)).not.toContain('private-value'); expect(String(error)).toContain('BETTER_AUTH_SECRET'); return; }
    throw new Error('Expected validation failure');
  });
});
describe('test database guard', () => {
  it('accepts only explicit local test environment', () => expect(assertTestDatabase({ NODE_ENV: 'test', TEST_DATABASE_URL: 'postgresql://owner:local@localhost:5433/novatecx_test' })).toContain('novatecx_test'));
  it.each([
    { NODE_ENV: 'production', TEST_DATABASE_URL: 'postgresql://localhost/novatecx_test' },
    { NODE_ENV: 'test', TEST_DATABASE_URL: 'postgresql://remote.example/novatecx_test' },
    { NODE_ENV: 'test', TEST_DATABASE_URL: 'postgresql://localhost/novatecx' },
    { NODE_ENV: 'test', TEST_DATABASE_URL: 'postgresql://localhost/novatecx_test%2fother' },
  ])('rejects unsafe database targets', value => expect(() => assertTestDatabase(value)).toThrow());
});

