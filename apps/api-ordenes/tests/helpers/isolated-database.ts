import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { schema } from '../../../../packages/database/src/client';
import { assertTestDatabase } from '../../../../tests/helpers/database';

export async function isolatedDatabase(poolSize = 4, migrationCount?:number) {
  if (!Number.isInteger(poolSize) || poolSize < 1 || poolSize > 10) throw new Error('Invalid fixture pool size');
  const connectionString = assertTestDatabase(process.env);
  const namespace = 'fixture_' + randomUUID().replaceAll('-', '');
  const root = new pg.Pool({ connectionString, max: 1 });
  await root.query('CREATE SCHEMA "' + namespace + '"');
  const pool = new pg.Pool({ connectionString, max: poolSize, options: '-c search_path=' + namespace, connectionTimeoutMillis: 3000, statement_timeout: 5000 });
  async function close() {
    await pool.end();
    try {
      if (/^fixture_[a-f0-9]{32}$/.test(namespace)) await root.query('DROP SCHEMA "' + namespace + '" CASCADE');
    } finally { await root.end(); }
  }
  try {
    for (const migration of readMigrationFiles({ migrationsFolder: 'packages/database/migrations' }).slice(0,migrationCount)) {
      for (const statement of migration.sql) await pool.query(statement.replaceAll('"public".', '"' + namespace + '".'));
    }
    return { db: drizzle(pool, { schema }), pool, close, namespace };
  } catch (error) { await close(); throw error; }
}
