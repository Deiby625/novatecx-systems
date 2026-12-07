import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import pg from 'pg';
export async function preflightBusiness(pool:pg.Pool){
 return pool.connect().then(async client=>{try{
  await client.query('BEGIN READ ONLY');
  const column=await client.query("SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='project' AND column_name='company_id'");
  const projects=await client.query(column.rowCount?'SELECT count(*)::int AS count FROM project WHERE company_id IS NULL':'SELECT count(*)::int AS count FROM project');
  const link=await client.query("SELECT to_regclass('contact_client_link') AS name");
  const assignments=await client.query(link.rows[0].name?'SELECT count(*)::int AS count FROM client_project a WHERE NOT EXISTS (SELECT 1 FROM contact_client_link l WHERE l.client_user_id=a.client_user_id)':'SELECT count(*)::int AS count FROM client_project');
  await client.query('COMMIT');return {projectsWithoutCompany:projects.rows[0].count as number,assignmentsWithoutContact:assignments.rows[0].count as number};
 }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}});
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
 const env=fileURLToPath(new URL('../../../.env',import.meta.url));if(existsSync(env))process.loadEnvFile(env);
 const raw=process.env.MIGRATION_DATABASE_URL;if(!raw)throw new Error('MIGRATION_DATABASE_URL required');const url=new URL(raw);
 if(!['localhost','127.0.0.1'].includes(url.hostname)||!['/novatecx','/novatecx_test'].includes(url.pathname))throw new Error('Preflight local only; destination rejected');
 const pool=new pg.Pool({connectionString:raw,max:1});try{const result=await preflightBusiness(pool);console.log(JSON.stringify({host:url.hostname,database:url.pathname.slice(1),...result}));if(result.projectsWithoutCompany||result.assignmentsWithoutContact)process.exitCode=2;}finally{await pool.end();}
}
