import {existsSync,writeFileSync,unlinkSync,mkdirSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {serve} from '@hono/node-server';
import {createClient} from 'redis';
import {isolatedDatabase} from './helpers/isolated-database';
import {seedBusinessLoad} from '../../../tests/fixtures/business-load';
import {schema} from '../../../packages/database/src/client';
import {createAuth} from '../src/auth/config';
import {createApp} from '../src/http/app';
import {authRoutes} from '../src/auth/routes';
import {profileRoutes} from '../src/modules/profile/routes';
import {companiesRoutes} from '../src/modules/companies/routes';
import {contactsRoutes} from '../src/modules/contacts/routes';
import {projectsRoutes} from '../src/modules/projects/routes';
import {browser} from './helpers/auth';
if(existsSync('.env'))process.loadEnvFile('.env');process.env.NODE_ENV='test';
if(existsSync('.load-business-session.json'))throw new Error('Existing business fixture must be cleaned up first');
const fixture=await isolatedDatabase(10),control=randomBytes(32).toString('hex');
const options={origin:'http://localhost:5176',secret:randomBytes(32).toString('hex'),securitySecret:randomBytes(32).toString('hex'),sendReset:async()=>{}};
const app=createApp({...options,checkDatabase:async()=>{await fixture.pool.query('SELECT 1');}}),auth=createAuth(fixture.db,options);
app.route('/',authRoutes(fixture.db,auth,options));app.route('/',profileRoutes(fixture.db,auth));app.route('/',companiesRoutes(fixture.db,auth));app.route('/',contactsRoutes(fixture.db,auth));app.route('/',projectsRoutes(fixture.db,auth));
app.post('/__business-mode',async c=>{
 if(c.req.header('x-load-control')!==control)return c.text('Forbidden',403);const mode=(await c.req.json()).mode;if(!['available','unavailable'].includes(mode))return c.text('Invalid',400);
 const redis=createClient({url:mode==='available'?'redis://127.0.0.1:6379':'redis://127.0.0.1:6398',socket:{connectTimeout:300,reconnectStrategy:false}});redis.on('error',()=>{});let reachable=false;try{await redis.connect();reachable=await redis.ping()==='PONG';}catch{/* Deliberately isolated failure; shared Redis is not stopped. */}finally{if(redis.isOpen)redis.destroy();}
 return c.json({mode,reachable,applicationCache:false});
});
try{
 await seedBusinessLoad(fixture.pool);const sessions=[];const grants=await fixture.db.select().from(schema.globalPermission);const permissionIds=grants.filter(g=>['companies.read','contacts.read','projects.read_global'].includes(g.capability)).map(g=>g.id);
 for(let i=0;i<20;i++){const email='business-load-'+i+'@example.test',password='Synthetic-load-password-2026!';const {user}=await auth.api.createUser({body:{name:'Carga '+i,email,password}});await fixture.db.insert(schema.profile).values({userId:user.id,status:'active'});await fixture.db.insert(schema.userGlobalPermission).values(permissionIds.map(permissionId=>({userId:user.id,permissionId})));const client=browser(app,options.origin);if((await client.request('/api/auth/sign-in/email',{email,password})).status!==200)throw new Error('Load login failed');sessions.push([...client.cookies]);}
 const plans:Record<string,unknown>={};for(const [name,query] of Object.entries({companies:"SELECT * FROM company WHERE archived_at IS NULL AND name ILIKE '%001%' ORDER BY name,id LIMIT 25",contacts:"SELECT * FROM company_contact WHERE archived_at IS NULL AND name ILIKE '%001%' ORDER BY name,id LIMIT 25",projects:"SELECT * FROM project WHERE name ILIKE '%001%' ORDER BY name,id LIMIT 25"}))plans[name]=(await fixture.pool.query('EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) '+query)).rows;
 const evidence='specs/002-empresas-contactos-proyectos/evidence/performance';mkdirSync(evidence,{recursive:true});writeFileSync(evidence+'/plans.json',JSON.stringify(plans,null,2));writeFileSync(evidence+'/indexes.json',JSON.stringify((await fixture.pool.query("SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname=current_schema() AND tablename IN ('company','company_contact','project','project_area') ORDER BY tablename,indexname")).rows,null,2));
 writeFileSync('.load-business-session.json',JSON.stringify({namespace:fixture.namespace,sessions,control}),{mode:0o600});const server=serve({fetch:app.fetch,hostname:'127.0.0.1',port:3003});let stopping=false;async function stop(){if(stopping)return;stopping=true;await new Promise<void>(r=>server.close(()=>r()));await fixture.close();if(existsSync('.load-business-session.json'))unlinkSync('.load-business-session.json');}
 process.once('SIGINT',()=>void stop());process.once('SIGTERM',()=>void stop());console.log('Business load ready: isolated 10k companies / 30k contacts / 20k projects, 20 users.');
}catch(e){await fixture.close();throw e;}
