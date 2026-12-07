import nodemailer from 'nodemailer';
import {processMail} from '../src/mail/worker';
import {contactClientRoutes} from '../src/modules/contacts/client-routes';
import {contactsRoutes} from '../src/modules/contacts/routes';
import {companiesRoutes} from '../src/modules/companies/routes';
// Test entry point only. Never imported by the production bundle.
import {existsSync,writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {serve} from '@hono/node-server';
import {isolatedDatabase} from './helpers/isolated-database';
import {schema} from '../../../packages/database/src/client';
import {createAuth} from '../src/auth/config';
import {createApp} from '../src/http/app';
import {authRoutes} from '../src/auth/routes';
import {profileRoutes} from '../src/modules/profile/routes';
import {usersRoutes} from '../src/modules/users/routes';
import {projectsRoutes} from '../src/modules/projects/routes';
import {projectScope,getProjectSection} from '../src/modules/projects/repository';
import {authenticated} from '../src/auth/access';
import {AccessDenied} from '../src/authorization/policy';
import {seedProjectFixtures} from '../../../tests/helpers/project-fixtures';
import {seedClientFixtures,privateDocumentFixture} from '../../../tests/helpers/client-fixtures';
import {clientProjectsRoutes} from '../src/modules/client-projects/routes';
import {z} from 'zod';
if(existsSync('.env'))process.loadEnvFile('.env');
const fixture=await isolatedDatabase();
writeFileSync('.e2e-schema.json',JSON.stringify({namespace:fixture.namespace}));
const options={origin:'http://localhost:5174',secret:randomBytes(32).toString('hex'),securitySecret:randomBytes(32).toString('hex'),encryptionKey:randomBytes(32).toString('hex'),sendReset:async()=>{}};
const auth=createAuth(fixture.db,options);
for(const name of ['contact-access','business-mobile','project-management','contacts','companies','flow','360','390','768','1440','internal','a11y360','a11y390','a11y768','a11y1440','list-context']){
 const {user}=await auth.api.createUser({body:{name:'Equipo '+name,email:name+'@example.test',password:'Synthetic-password-2026!'}});
 await fixture.db.insert(schema.profile).values({userId:user.id,status:'active',globalRole:name==='internal'?'none':'admin'});
}
for(let i=0;i<26;i++){
 const id=crypto.randomUUID();await fixture.db.insert(schema.user).values({id,name:'Persona '+String(i).padStart(2,'0'),email:'person'+i+'@example.test'});
 await fixture.db.insert(schema.profile).values({userId:id,status:'pending'});
}
const areas=await fixture.db.insert(schema.area).values([{code:'it',name:'Informática'},{code:'networks',name:'Redes'},{code:'electrical',name:'Eléctrica'},{code:'accounting',name:'Contabilidad'},{code:'hr',name:'RR. HH.'}]).returning();
const roles=await fixture.db.insert(schema.role).values([{code:'project_manager',scope:'operational'},{code:'supervisor',scope:'operational'},{code:'technician',scope:'operational'},{code:'accounting',scope:'department'},{code:'hr',scope:'department'}]).returning();
for(const a of areas)for(const r of roles)if((['it','networks','electrical'].includes(a.code)&&r.scope==='operational')||a.code===r.code)await fixture.db.insert(schema.areaRole).values({areaId:a.id,roleId:r.id});
const [readProjects]=await fixture.db.insert(schema.permission).values({module:'projects',action:'read'}).returning();
const technician=roles.find(r=>r.code==='technician')!;
await fixture.db.insert(schema.rolePermission).values({roleId:technician.id,permissionId:readProjects!.id});
const {user:projectUser}=await auth.api.createUser({body:{name:'Equipo proyectos',email:'projects@example.test',password:'Synthetic-password-2026!'}});
await fixture.db.insert(schema.profile).values({userId:projectUser.id,status:'active'});
const networks=areas.find(a=>a.code==='networks')!,electrical=areas.find(a=>a.code==='electrical')!;
await fixture.db.insert(schema.membership).values([networks,electrical].map(a=>({userId:projectUser.id,areaId:a.id,roleId:technician.id})));
await seedProjectFixtures(fixture.pool,networks.id,electrical.id,areas.find(a=>a.code==='it')!.id);
const clients:string[]=[];
for(const name of ['a','b','empty']){
 const {user}=await auth.api.createUser({body:{name:'Cliente '+name,email:'client-'+name+'@example.test',password:'Synthetic-password-2026!'}});
 await fixture.db.insert(schema.profile).values({userId:user.id,status:'active',kind:'client'});clients.push(user.id);
}
await seedClientFixtures(fixture.pool,clients[0]!,clients[1]!);
const privateFiles=await privateDocumentFixture();
writeFileSync('.e2e-schema.json',JSON.stringify({namespace:fixture.namespace,privateDirectory:privateFiles.directory}));
const app=createApp({...options,checkDatabase:async()=>{await fixture.pool.query('SELECT 1');}});
app.route('/',authRoutes(fixture.db,auth,options));app.route('/',profileRoutes(fixture.db,auth));app.route('/',usersRoutes(fixture.db,auth,options));
app.route('/',projectsRoutes(fixture.db,auth));app.route('/',companiesRoutes(fixture.db,auth));app.route('/',contactsRoutes(fixture.db,auth));app.route('/',contactClientRoutes(fixture.db,auth,options));
app.route('/',clientProjectsRoutes(fixture.db,auth,privateFiles));
// Protected synthetic records/files demonstrate the scope boundary, without shipping a generic resource API.
app.get('/api/v1/test-fixtures/projects/:id/areas/:areaId/:resource',async c=>{
 const {context}=await authenticated(fixture.db,auth,c.req.raw.headers);
 const projectId=c.req.param('id'),areaId=c.req.param('areaId');
 if(!z.uuid().safeParse(projectId).success||!z.uuid().safeParse(areaId).success||c.req.header('X-Area-Id')!==areaId)throw new AccessDenied(400,'INVALID_INPUT');
 await projectScope(fixture.db,context,areaId);await getProjectSection(fixture.db,projectId,areaId);
 if(c.req.param('resource')==='records'){
  const result=await fixture.pool.query('SELECT id FROM area_record WHERE project_id=$1 AND area_id=$2 ORDER BY id',[projectId,areaId]);
  return c.json({items:result.rows,total:result.rowCount});
 }
 const fileId=c.req.param('resource');if(!z.uuid().safeParse(fileId).success)throw new AccessDenied(404,'NOT_FOUND');
 const result=await fixture.pool.query<{content:string}>('SELECT content FROM area_record WHERE id=$1 AND project_id=$2 AND area_id=$3',[fileId,projectId,areaId]);
 if(!result.rows[0])throw new AccessDenied(404,'NOT_FOUND');return c.text(result.rows[0].content);
});
app.post('/api/v1/test-fixtures/deliver-mail',async c=>{await authenticated(fixture.db,auth,c.req.raw.headers,{admin:true,recent:true});const transport=nodemailer.createTransport({host:'127.0.0.1',port:1025,secure:false});for(let i=0;i<10;i++)await processMail(fixture.db,options.encryptionKey,'test@novatecx.example',mail=>transport.sendMail(mail));return c.json({delivered:true});});
const server=serve({fetch:app.fetch,port:3001,hostname:'127.0.0.1'});
console.log('Isolated E2E API ready');
async function shutdown(){server.close();await privateFiles.close();await fixture.close();}
process.once('SIGTERM',()=>void shutdown());process.once('SIGINT',()=>void shutdown());




