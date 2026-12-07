import pg from 'pg';

export function assertTestDatabase(environment: Record<string, string | undefined>): string {
  if (environment.NODE_ENV !== 'test') throw new Error('Database tests require NODE_ENV=test');
  const value = environment.TEST_DATABASE_URL;
  if (!value) throw new Error('TEST_DATABASE_URL is required');
  const url = new URL(value);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
      decodeURIComponent(url.pathname) !== '/novatecx_test') {
    throw new Error('Only a local database named novatecx_test is allowed');
  }
  return value;
}

export function createTestPool(environment: Record<string, string | undefined>) {
  return new pg.Pool({ connectionString: assertTestDatabase(environment), max: 2, connectionTimeoutMillis: 3000, statement_timeout: 5000 });
}
// Destructive reset is intentionally not supplied; migrations/fixtures use isolated transactions.

