import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { grantBusinessRuntime } from './runtime-business-grants';
const rootEnv = fileURLToPath(new URL('../../../.env', import.meta.url));
if(existsSync(rootEnv)) process.loadEnvFile(rootEnv);
if(!process.env.MIGRATION_DATABASE_URL) throw new Error('MIGRATION_DATABASE_URL required');
const pool = new pg.Pool({connectionString:process.env.MIGRATION_DATABASE_URL,max:1,connectionTimeoutMillis:5000});
// Bound the entire pre-deploy command, not just each SQL statement.
const deadline=setTimeout(()=>{console.error('Migration deadline exceeded');process.exit(1);},300_000);
deadline.unref();
const client = await pool.connect();
try {
 await client.query("SET lock_timeout='10s'");
 await client.query("SET statement_timeout='300s'");
 await client.query('SELECT pg_advisory_lock(736201)');
 await migrate(drizzle(client), {migrationsFolder:process.env.MIGRATIONS_DIR??fileURLToPath(new URL('../migrations',import.meta.url))});
 if(await grantBusinessRuntime(client,process.env.MIGRATION_DATABASE_URL,process.env.DATABASE_URL))console.log('Business runtime privileges applied');
 console.log('Migrations applied');
} finally { try{await client.query('SELECT pg_advisory_unlock(736201)');}finally{client.release();await pool.end();clearTimeout(deadline);} }
