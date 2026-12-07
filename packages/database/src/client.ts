import * as contacts from './schema/contacts';
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as auth from './schema/auth';
import * as access from './schema/access';
import * as security from './schema/security';
import * as invitations from './schema/invitations';
import * as projects from './schema/projects';
import * as publications from './schema/publications';
import * as companies from './schema/companies';
export const schema = { ...auth, ...access, ...security, ...invitations, ...projects, ...publications,...companies,...contacts };
export function createDatabase(connectionString: string, mode: 'api'|'worker' = 'api') {
  const pool = new pg.Pool({ connectionString, max:mode === 'api'?10:2, connectionTimeoutMillis:3000, statement_timeout:5000 });
  // pg emits idle-connection errors outside request promises; keep the process alive.
  pool.on('error', () => console.error(JSON.stringify({level:'error',event:'database_pool_connection_lost'})));
  return { pool, db:drizzle(pool,{schema}) };
}
export type Database = ReturnType<typeof createDatabase>['db'];

