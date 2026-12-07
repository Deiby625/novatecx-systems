import {randomBytes} from 'node:crypto';
import {beforeEach,afterEach,it,expect} from 'vitest';
import {eq} from 'drizzle-orm';
import {isolatedDatabase} from '../helpers/isolated-database';
import {browser,totp} from '../helpers/auth';
import {schema} from '../../../../packages/database/src/client';
import {createAuth} from '../../src/auth/config';
import {authRoutes} from '../../src/auth/routes';
import {createApp} from '../../src/http/app';
import {projectsRoutes} from '../../src/modules/projects/routes';
const options={origin:'http://localhost:3000',secret:randomBytes(32).toString('hex'),securitySecret:randomBytes(32).toString('hex'),sendReset:async()=>{}};
let fixture:Awaited<ReturnType<typeof isolatedDatabase>>;
beforeEach(async()=>{fixture=await isolatedDatabase();});afterEach(async()=>{await fixture?.close();});
async function setup(kind:'internal'|'client'|'admin'='internal',granted=true){
 const {db}=fixture,auth=createAuth(db,options),app=createApp({...options,checkDatabase:async()=>{}});
 app.route('/',authRoutes(db,auth,options));app.route('/',projectsRoutes(db,auth));
 const email='scope@example.test',password='Synthetic-password-2026!';
 const {user}=await auth.api.createUser({body:{name:'Scope',email,password}});
 await db.insert(schema.profile).values({userId:user.id,status:'active',kind:kind==='client'?'client':'internal',globalRole:kind==='admin'?'admin':'none'});
 const [a,b]=await db.insert(schema.area).values([{code:'networks',name:'Redes'},{code:'electrical',name:'Eléctrica'}]).returning();
 const [role]=await db.insert(schema.role).values({code:'technician',scope:'operational'}).returning();
 const [permission]=await db.insert(schema.permission).values({module:'projects',action:'read'}).returning();
 await db.insert(schema.areaRole).values([{areaId:a!.id,roleId:role!.id},{areaId:b!.id,roleId:role!.id}]);
 if(kind!=='client')await db.insert(schema.membership).values({userId:user.id,areaId:a!.id,roleId:role!.id});
 if(granted)await db.insert(schema.rolePermission).values({roleId:role!.id,permissionId:permission!.id});
 const [company]=await db.insert(schema.company).values({rut:'111111111',name:'Fixture'}).returning();
 const [shared,hidden]=await db.transaction(async tx=>{const rows=await tx.insert(schema.project).values([{name:'Compartido',companyId:company!.id},{name:'Solo eléctrica',companyId:company!.id}]).returning();const [shared,hidden]=rows;
 await tx.insert(schema.projectArea).values([{projectId:shared!.id,areaId:a!.id},{projectId:shared!.id,areaId:b!.id},{projectId:hidden!.id,areaId:b!.id}]);return rows;});
 const client=browser(app);await client.request('/api/auth/sign-in/email',{email,password});
 if(kind==='admin'){
  const enrollment=await(await client.request('/api/auth/two-factor/enable',{password})).json();
  await client.request('/api/auth/two-factor/verify-totp',{code:totp(enrollment.totpURI)});
 }
 return {app,client,user,a:a!,b:b!,role:role!,shared:shared!,hidden:hidden!,headers:{'X-Area-Id':a!.id}};
}
it('filters rows, section metadata and totals by the selected membership in SQL',async()=>{
 const {client,headers,a,shared}=await setup();
 const response=await client.request('/api/v1/projects?page=999&pageSize=10',undefined,'GET',headers);
 expect(response.status).toBe(200);const data=await response.json();
 expect(data).toMatchObject({page:1,total:1});expect(data.items).toHaveLength(1);
 expect(data.items[0]).toMatchObject({id:shared.id,areas:[{id:a.id,name:'Redes'}]});
 expect(JSON.stringify(data)).not.toMatch(/Eléctrica|Solo eléctrica|userId|roleId/);
 expect((await client.request('/api/v1/projects?q=eléctrica',undefined,'GET',headers)).status).toBe(200);
 expect((await(await client.request('/api/v1/projects?q=eléctrica',undefined,'GET',headers)).json()).total).toBe(0);
});
it('rejects missing, malformed, forged or mismatched context and unknown IDs',async()=>{
 const {client,app,headers,b,shared,hidden}=await setup();
 expect((await app.request('/api/v1/projects')).status).toBe(401);
 expect((await client.request('/api/v1/projects')).status).toBe(400);
 expect((await client.request('/api/v1/projects',undefined,'GET',{'X-Area-Id':'bad'})).status).toBe(400);
 expect((await client.request('/api/v1/projects',undefined,'GET',{'X-Area-Id':b.id})).status).toBe(404);
 for(const id of [shared.id,hidden.id,crypto.randomUUID()])expect((await client.request(`/api/v1/projects/${id}/areas/${b.id}`,undefined,'GET',{'X-Area-Id':b.id})).status).toBe(404);
 expect((await client.request(`/api/v1/projects/${shared.id}/areas/${b.id}`,undefined,'GET',headers)).status).toBe(400);
 expect((await client.request('/api/v1/projects?pageSize=1000',undefined,'GET',headers)).status).toBe(400);
 expect((await client.request('/api/v1/test-fixtures/records')).status).toBe(404);
});
it('allows administrators to read all active project sections without a membership',async()=>{
 const {client,b,shared}=await setup('admin');
 const data=await(await client.request('/api/v1/projects')).json();expect(data.total).toBe(2);
 expect(data.items.find((p:{id:string})=>p.id===shared.id).areas).toHaveLength(2);
 expect((await client.request(`/api/v1/projects/${shared.id}/areas/${b.id}`,undefined,'GET',{'X-Area-Id':b.id})).status).toBe(200);
});
it('revokes permission, membership and inactive areas on the next request',async()=>{
 const {client,headers,role,a,shared}=await setup();
 const path=`/api/v1/projects/${shared.id}/areas/${a.id}`;
 expect((await client.request(path,undefined,'GET',headers)).status).toBe(200);
 await fixture.db.update(schema.membership).set({active:false});
 expect((await client.request(path,undefined,'GET',headers)).status).toBe(404);
 await fixture.db.update(schema.membership).set({active:true});
 await fixture.db.update(schema.area).set({active:false}).where(eq(schema.area.id,a.id));
 expect((await client.request(path,undefined,'GET',headers)).status).toBe(404);
 await fixture.db.update(schema.area).set({active:true});
 await fixture.db.delete(schema.rolePermission).where(eq(schema.rolePermission.roleId,role.id));
 expect((await client.request(path,undefined,'GET',headers)).status).toBe(404);
});
it.each(['accounting','hr'])('does not give %s implicit project access',async code=>{
 const {client,headers,role}=await setup('internal',false);
 await fixture.db.update(schema.role).set({code,scope:'department'}).where(eq(schema.role.id,role.id));
 expect((await client.request('/api/v1/projects',undefined,'GET',headers)).status).toBe(404);
});
it('does not allow clients into the internal project API',async()=>{
 const {client,headers}=await setup('client');expect((await client.request('/api/v1/projects',undefined,'GET',headers)).status).toBe(403);
});
it('never transfers a permission from one area role to another assigned area',async()=>{
 const {client,user,b}=await setup();
 const [restricted]=await fixture.db.insert(schema.role).values({code:'supervisor',scope:'operational'}).returning();
 await fixture.db.insert(schema.areaRole).values({areaId:b.id,roleId:restricted!.id});
 await fixture.db.insert(schema.membership).values({userId:user.id,areaId:b.id,roleId:restricted!.id});
 expect((await client.request('/api/v1/projects',undefined,'GET',{'X-Area-Id':b.id})).status).toBe(404);
});
