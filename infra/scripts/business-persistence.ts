import {randomUUID,randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import pg from 'pg';
const suffix=randomUUID().replaceAll('-',''),name='novatecx-persistence-'+suffix,volume=name+'-data',password=randomBytes(32).toString('hex');
function docker(args:string[]){return execFileSync('docker',args,{env:{...process.env,POSTGRES_PASSWORD:password},encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:60000}).trim();}
function assertOwnership(label:string){if(label!==suffix)throw new Error('Cleanup ownership mismatch');}
const source=docker(['ps','--filter','label=com.docker.compose.project=novatecx-local','--filter','label=com.docker.compose.service=postgres-test','--format','{{.ID}}']);
if(!/^[a-f0-9]{12}$/.test(source))throw new Error('Expected isolated local test PostgreSQL');
const image=docker(['inspect','--format','{{.Image}}',source]);let volumeCreated=false,containerCreated=false;
async function ready(url:string){for(let n=0;n<40;n++){const pool=new pg.Pool({connectionString:url,max:1,connectionTimeoutMillis:1000});try{await pool.query('SELECT 1');return;}catch{await new Promise(r=>setTimeout(r,500));}finally{await pool.end();}}throw new Error('PostgreSQL readiness timeout');}
try{
 docker(['volume','create','--label','novatecx.probe='+suffix,volume]);volumeCreated=true;
 docker(['run','-d','--name',name,'--label','novatecx.probe='+suffix,'-e','POSTGRES_USER=novatecx_owner','-e','POSTGRES_DB=novatecx_persistence','-e','POSTGRES_PASSWORD','-p','127.0.0.1::5432','-v',volume+':/var/lib/postgresql/data',image]);containerCreated=true;
 const binding=JSON.parse(docker(['inspect','--format','{{json .NetworkSettings.Ports}}',name]))['5432/tcp'][0];
 if(binding.HostIp!=='127.0.0.1'||!/^\d+$/.test(binding.HostPort))throw new Error('Unexpected port binding');
 let url='postgresql://novatecx_owner:'+password+'@127.0.0.1:'+binding.HostPort+'/novatecx_persistence';await ready(url);
 execFileSync(process.execPath,['--import','tsx','packages/database/src/migrate.ts'],{env:{...process.env,MIGRATION_DATABASE_URL:url,DATABASE_URL:url},stdio:['ignore','pipe','pipe'],timeout:310000});
 let pool=new pg.Pool({connectionString:url,max:1});let before:number;
 try{await pool.query("INSERT INTO company(name,rut_normalized) VALUES('Persistence probe','111111111')");before=Number((await pool.query('SELECT count(*) FROM drizzle.__drizzle_migrations')).rows[0].count);}finally{await pool.end();}
 docker(['restart',name]);const restartedBinding=JSON.parse(docker(['inspect','--format','{{json .NetworkSettings.Ports}}',name]))['5432/tcp'][0];if(restartedBinding.HostIp!=='127.0.0.1'||!/^\d+$/.test(restartedBinding.HostPort))throw new Error('Unexpected restarted port');const restartedUrl=new URL(url);restartedUrl.port=restartedBinding.HostPort;url=restartedUrl.toString();await ready(url);pool=new pg.Pool({connectionString:url,max:1});
 try{const rows=await pool.query("SELECT count(*)::int total FROM company WHERE name='Persistence probe'");const after=Number((await pool.query('SELECT count(*) FROM drizzle.__drizzle_migrations')).rows[0].count);if(rows.rows[0].total!==1||before!==after)throw new Error('Persistence failed');
 const evidence='specs/002-empresas-contactos-proyectos/evidence/restore';mkdirSync(evidence,{recursive:true});writeFileSync(evidence+'/persistence.json',JSON.stringify({date:new Date().toISOString(),migrations:after,companyPreserved:true,isolatedNamedVolume:true,containerRestarted:true,image},null,2));console.log('Docker restart persistence verified: '+after+' migrations and synthetic company preserved.');}finally{await pool.end();}
}finally{
 if(containerCreated){const label=docker(['inspect','--format','{{index .Config.Labels "novatecx.probe"}}',name]);assertOwnership(label);docker(['rm','-f',name]);}
 if(volumeCreated){const label=docker(['volume','inspect','--format','{{index .Labels "novatecx.probe"}}',volume]);assertOwnership(label);docker(['volume','rm',volume]);}
}
