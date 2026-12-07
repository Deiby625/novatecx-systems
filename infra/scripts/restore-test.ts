import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import pg from 'pg';
import {grantBusinessRuntime} from '../../packages/database/src/runtime-business-grants';

if (existsSync('.env')) process.loadEnvFile('.env');
const connection = new URL(process.env.TEST_DATABASE_URL ?? 'http://invalid');
if (!['localhost', '127.0.0.1', '[::1]'].includes(connection.hostname) || connection.pathname !== '/novatecx_test' || connection.port !== '5433' || connection.username !== 'novatecx_owner') throw new Error('Only the local isolated test database on port 5433 is allowed');
const container = execFileSync('docker', ['ps', '--filter', 'label=com.docker.compose.project=novatecx-local', '--filter', 'label=com.docker.compose.service=postgres-test', '--format', '{{.ID}}'], { encoding: 'utf8' }).trim();
if (!/^[a-f0-9]{12}$/.test(container)) throw new Error('Expected exactly one local PostgreSQL test container');
const suffix = randomUUID().replaceAll('-', '');
const source = 'restore_source_' + suffix;
const target = 'restore_target_' + suffix;
const dump = '/tmp/novatecx-restore-' + suffix + '.dump';
const created: string[] = [];
const root = new pg.Pool({ connectionString: connection.toString(), max: 1 });
function url(name: string) { const result = new URL(connection); result.pathname = '/' + name; return result.toString(); }
function docker(args: string[]) { return execFileSync('docker', ['exec', container, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
try {
  for (const name of [source, target]) {
    // CREATE fails if a database exists. Only names successfully created here enter cleanup.
    await root.query('CREATE DATABASE "' + name + '"');
    created.push(name);
  }
  execFileSync(process.execPath, ['--import', 'tsx', 'packages/database/src/migrate.ts'], {
    env: { ...process.env, MIGRATION_DATABASE_URL: url(source) }, stdio: ['ignore', 'pipe', 'pipe'], timeout: 310_000,
  });
  const seed = new pg.Pool({ connectionString: url(source), max: 1 });
  let migrationCount: number;
  try {
    await seed.query('CREATE TABLE restore_probe (id integer PRIMARY KEY, value text NOT NULL)');
    await seed.query("INSERT INTO restore_probe VALUES (1,'synthetic restore verification')");
    await seed.query("INSERT INTO company(name,rut_normalized) VALUES ('Restore company','111111111')");
    await seed.query("INSERT INTO company_contact(company_id,name) SELECT id,'Restore contact' FROM company WHERE rut_normalized='111111111'");
    await seed.query('BEGIN');
    await seed.query("INSERT INTO area(code,name) VALUES('restore','Restore area')");
    await seed.query("INSERT INTO project(company_id,name) SELECT id,'Restore project' FROM company WHERE rut_normalized='111111111'");
    await seed.query("INSERT INTO project_area(project_id,area_id) SELECT p.id,a.id FROM project p CROSS JOIN area a WHERE p.name='Restore project' AND a.code='restore'");
    await seed.query("INSERT INTO project_contact(project_id,company_id,contact_id) SELECT p.id,p.company_id,c.id FROM project p JOIN company_contact c ON c.company_id=p.company_id WHERE p.name='Restore project'");
    await seed.query('COMMIT');
    await seed.query(`INSERT INTO "user"(id,name,email) VALUES('restore-client','Restore client','restore-client@example.test')`);
    await seed.query("INSERT INTO user_profile(user_id,kind,status) VALUES('restore-client','client','pending')");
    await seed.query("INSERT INTO contact_client_link(contact_id,company_id,client_user_id) SELECT id,company_id,'restore-client' FROM company_contact WHERE name='Restore contact'");
    await seed.query("INSERT INTO client_project(client_user_id,project_id,company_id) SELECT 'restore-client',id,company_id FROM project WHERE name='Restore project'");
    await seed.query("INSERT INTO invitation(user_id,token_hash,expires_at) VALUES('restore-client','synthetic-not-a-real-token',now()+interval '1 day')");
    await seed.query("INSERT INTO mail_outbox(invitation_id,recipient,kind,encrypted_payload,expires_at) SELECT id,'restore-client@example.test','invitation','synthetic-not-deliverable',expires_at FROM invitation");
    migrationCount = Number((await seed.query('SELECT count(*) FROM drizzle.__drizzle_migrations')).rows[0].count);
    if (!migrationCount) throw new Error('No migrations to verify');
  } finally { await seed.end(); }
  docker(['pg_dump', '-U', 'novatecx_owner', '-d', source, '--format=custom', '--file', dump]);
  docker(['pg_restore', '-U', 'novatecx_owner', '-d', target, '--exit-on-error', '--no-owner', '--no-privileges', dump]);
  const restored = new pg.Pool({ connectionString: url(target), max: 1 });
  try {
    const row = (await restored.query('SELECT value FROM restore_probe WHERE id=1')).rows[0];
    const count = Number((await restored.query('SELECT count(*) FROM drizzle.__drizzle_migrations')).rows[0].count);
    const tables = (await restored.query("SELECT count(*)::int AS count FROM information_schema.tables WHERE table_schema='public'")).rows[0].count;
    if (row?.value !== 'synthetic restore verification' || count !== migrationCount || tables < 10) throw new Error('Restore verification failed');
    const searchIndexes=await restored.query("SELECT indexname FROM pg_indexes WHERE schemaname='public' AND indexname IN ('user_name_trgm','user_email_trgm','company_name_trgm','company_rut_trgm','contact_name_trgm','contact_email_trgm','project_name_trgm','project_code_trgm') AND indexdef LIKE '%USING gin%'");
    const extension=await restored.query("SELECT 1 FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE e.extname='pg_trgm' AND n.nspname='extensions'");
    if(searchIndexes.rowCount!==8||extension.rowCount!==1)throw new Error('Search indexes or extension missing after restore');
    const contacts=await restored.query("SELECT count(*)::int AS count FROM company_contact WHERE name='Restore contact'");
    if(contacts.rows[0].count!==1)throw new Error('Contact data missing after restore');
    const projectContacts=await restored.query('SELECT count(*)::int total FROM project_contact');
    if(projectContacts.rows[0].total!==1)throw new Error('Project relationships missing after restore');
    let guarded=false;try{await restored.query("DELETE FROM project_area WHERE project_id IN (SELECT id FROM project WHERE name='Restore project')");}catch{guarded=true;}
    if(!guarded)throw new Error('Last-area protection missing after restore');
    guarded=false;try{await restored.query("UPDATE company SET archived_at=now() WHERE rut_normalized='111111111'");}catch{guarded=true;}
    if(!guarded)throw new Error('Project archive protection missing after restore');
    const linked=await restored.query('SELECT count(*)::int total FROM contact_client_link');
    if(linked.rows[0].total!==1)throw new Error('Client link missing after restore');
    guarded=false;try{await restored.query("UPDATE contact_client_link SET client_user_id='invalid'");}catch{guarded=true;}
    if(!guarded)throw new Error('Immutable client link guard missing');
    const fk=await restored.query("SELECT count(*)::int total FROM pg_constraint WHERE contype='f' AND conrelid='client_project'::regclass");
    if(fk.rows[0].total<4)throw new Error('Assignment foreign keys missing');
    const runtimeRole='restore_runtime_'+suffix;
    await root.query('CREATE ROLE "'+runtimeRole+'" NOLOGIN');
    try{
      const runtimeUrl=new URL(url(target));runtimeUrl.username=runtimeRole;
      const grantClient=await restored.connect();try{await grantBusinessRuntime(grantClient,url(target),runtimeUrl.toString());}finally{grantClient.release();}
      const privileges=await restored.query("SELECT has_table_privilege($1,'contact_client_link','INSERT') link,has_table_privilege($1,'client_project','UPDATE') assignment,has_table_privilege($1,'contact_client_link','DELETE') forbidden",[runtimeRole]);
      if(!privileges.rows[0].link||!privileges.rows[0].assignment||privileges.rows[0].forbidden)throw new Error('Runtime grants incorrect');
    }finally{await restored.query('DROP OWNED BY "'+runtimeRole+'"');await root.query('DROP ROLE "'+runtimeRole+'"');}
    await restored.query("UPDATE project SET status='archived' WHERE name='Restore project'");
    await restored.query("UPDATE company SET archived_at=now() WHERE rut_normalized='111111111'");
    const activeContacts=await restored.query('SELECT count(*)::int AS count FROM company_contact WHERE archived_at IS NULL');
    if(activeContacts.rows[0].count!==0)throw new Error('Contact archive trigger missing after restore');
    await restored.query("UPDATE company SET archived_at=NULL WHERE rut_normalized='111111111'");
    const restoredContacts=await restored.query('SELECT count(*)::int AS count FROM company_contact WHERE archived_at IS NULL');
    if(restoredContacts.rows[0].count!==0)throw new Error('Company restore must not reactivate contacts');
    await restored.query("UPDATE company_contact SET archived_at=NULL WHERE name='Restore contact'");
    const revoked=await restored.query("SELECT (SELECT count(*) FROM client_project WHERE active) assignments,(SELECT count(*) FROM invitation WHERE state='pending') invitations,(SELECT count(*) FROM mail_outbox WHERE encrypted_payload IS NOT NULL OR state<>'failed') payloads");
    if(Object.values(revoked.rows[0]).some(v=>Number(v)!==0))throw new Error('Revocation or restore without regrant failed');
    console.log(`Restore verified: ${count} migrations, ${tables} tables, synthetic data intact, pg_trgm and eight GIN indexes, client links, revocation and runtime grants verified.`);
  } finally { await restored.end(); }
} finally {
  try {
    for (const name of created.reverse()) {
      if (new RegExp('^restore_(source|target)_' + suffix + '$').test(name)) await root.query('DROP DATABASE "' + name + '"');
    }
    docker(['rm', '--', dump]);
  } finally { await root.end(); }
}
