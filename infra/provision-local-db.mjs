import { existsSync } from 'node:fs';
import pg from 'pg';
if(existsSync('.env'))process.loadEnvFile('.env');
const owner=new URL(process.env.MIGRATION_DATABASE_URL);
const runtime=new URL(process.env.DATABASE_URL);
if(owner.hostname!=='localhost'||runtime.hostname!=='localhost'||owner.pathname!=='/novatecx'||runtime.pathname!=='/novatecx'||runtime.username!=='novatecx_app')throw new Error('Local development targets only');
const pool=new pg.Pool({connectionString:owner.toString(),max:1});
try{
 const role=pg.escapeIdentifier(decodeURIComponent(runtime.username));
 const password=pg.escapeLiteral(decodeURIComponent(runtime.password));
 const found=await pool.query('SELECT 1 FROM pg_roles WHERE rolname=$1',[decodeURIComponent(runtime.username)]);
 if(!found.rowCount)await pool.query('CREATE ROLE '+role+' LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS PASSWORD '+password);
 await pool.query('GRANT CONNECT ON DATABASE novatecx TO '+role);
 await pool.query('GRANT USAGE ON SCHEMA public TO '+role);
 await pool.query('GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO '+role);
 await pool.query('GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO '+role);
 await pool.query('REVOKE UPDATE,DELETE,TRUNCATE ON audit_event FROM '+role);
 console.log('Local runtime role provisioned; audit log append-only');
}finally{await pool.end();}
