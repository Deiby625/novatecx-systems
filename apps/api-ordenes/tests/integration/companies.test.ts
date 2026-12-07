import {randomBytes} from 'node:crypto';
import {beforeEach,afterEach,expect,it} from 'vitest';
import {eq} from 'drizzle-orm';
import {isolatedDatabase} from '../helpers/isolated-database';
import {browser,totp} from '../helpers/auth';
import {schema} from '../../../../packages/database/src/client';
import {companyCreate} from '@novatecx/contracts';
import {createAuth} from '../../src/auth/config';
import {authRoutes} from '../../src/auth/routes';
import {createApp} from '../../src/http/app';
import {companiesRoutes} from '../../src/modules/companies/routes';
import {createCompany,updateCompany,archiveCompany} from '../../src/modules/companies/service';
import {usersRoutes} from '../../src/modules/users/routes';
import {globalGrants,changeGlobalGrants} from '../../src/modules/users/global-permissions';
import {preflightBusiness} from '../../../../packages/database/src/preflight-business';
import type {Actor} from '../../src/modules/users/service';
const options={origin:'http://localhost:3000',secret:randomBytes(32).toString('hex'),securitySecret:randomBytes(32).toString('hex'),encryptionKey:randomBytes(32).toString('hex'),sendReset:async()=>{}};
const password='Synthetic-password-2026!';let fixture:Awaited<ReturnType<typeof isolatedDatabase>>;
beforeEach(async()=>{fixture=await isolatedDatabase();});afterEach(async()=>{await fixture?.close();});
async function setup(){
 const auth=createAuth(fixture.db,options),app=createApp({...options,checkDatabase:async()=>{}});app.route('/',authRoutes(fixture.db,auth,options));app.route('/',companiesRoutes(fixture.db,auth));app.route('/',usersRoutes(fixture.db,auth,options));
 const {user}=await auth.api.createUser({body:{name:'Admin',email:'admin@example.test',password}});await fixture.db.insert(schema.profile).values({userId:user.id,status:'active',globalRole:'admin'});
 const client=browser(app);await client.request('/api/auth/sign-in/email',{email:user.email,password});const enrollment=await (await client.request('/api/auth/two-factor/enable',{password})).json();await client.request('/api/auth/two-factor/verify-totp',{code:totp(enrollment.totpURI)});
 const [session]=await fixture.db.select().from(schema.session).where(eq(schema.session.userId,user.id));const actor:Actor={id:user.id,sessionId:session!.id,requestId:crypto.randomUUID()};return {actor,client,user,app};
}
const input=companyCreate.parse({name:'Empresa de prueba',rut:'12.345.678-5'});
it('creates once under concurrent retry, rejects duplicate RUT and stale writes, preserves pagination and archive',async()=>{
 const {actor,client}=await setup(),key=crypto.randomUUID();const rows=await Promise.all([createCompany(fixture.db,actor,input,key),createCompany(fixture.db,actor,input,key)]);expect(rows[0].id).toBe(rows[1].id);
 await expect(createCompany(fixture.db,actor,input,crypto.randomUUID())).rejects.toMatchObject({code:'DUPLICATE'});
 await expect(createCompany(fixture.db,actor,{...input,name:'Different'},key)).rejects.toMatchObject({code:'IDEMPOTENCY_CONFLICT'});
 const results=await Promise.allSettled([1,2].map(()=>updateCompany(fixture.db,actor,rows[0].id,{version:1,name:'Renombrada'})));expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
 expect((await (await client.request('/api/v1/companies?page=999&pageSize=10')).json())).toMatchObject({total:1,page:1,items:[{name:'Renombrada',version:2}]});
 await archiveCompany(fixture.db,actor,rows[0].id,2,true,crypto.randomUUID());expect((await (await client.request('/api/v1/companies')).json()).total).toBe(0);
 await archiveCompany(fixture.db,actor,rows[0].id,3,false,crypto.randomUUID());expect((await (await client.request('/api/v1/companies')).json()).total).toBe(1);
 expect((await (await client.request('/api/v1/companies?q=%25')).json()).total).toBe(0);
});
it('denies malformed requests and unauthenticated access without leaking database details',async()=>{
 const {client,app}=await setup();expect((await browser(app).request('/api/v1/companies')).status).toBe(401);expect((await client.request('/api/v1/companies',{...input,rut:'bad'})).status).toBe(400);
 expect((await client.request('/api/v1/companies?pageSize=1000')).status).toBe(400);expect((await client.request('/api/v1/companies/not-uuid')).status).toBe(400);
 const response=await client.request('/api/v1/companies/'+crypto.randomUUID());expect(response.status).toBe(404);expect(response.headers.get('cache-control')).toBe('no-store');expect(JSON.stringify(await response.json())).not.toMatch(/SELECT|password|constraint/);
});
it('revokes delegated access immediately including idempotent retry; global permission edits require admin',async()=>{
 const admin=await setup();const userId=crypto.randomUUID();await fixture.db.insert(schema.user).values({id:userId,name:'Staff',email:'staff@example.test',emailVerified:true});await fixture.db.insert(schema.profile).values({userId,status:'active'});
 const sessionId=crypto.randomUUID();await fixture.db.insert(schema.session).values({id:sessionId,userId,token:crypto.randomUUID(),expiresAt:new Date(Date.now()+60000)});const actor={...admin.actor,id:userId,sessionId};
 await expect(createCompany(fixture.db,actor,input,crypto.randomUUID())).rejects.toMatchObject({code:'FORBIDDEN'});
 const catalog=await globalGrants(fixture.db,userId);await changeGlobalGrants(fixture.db,admin.actor,userId,1,catalog.catalog.map(p=>p.id));
 const key=crypto.randomUUID();await createCompany(fixture.db,actor,input,key);
 await expect(changeGlobalGrants(fixture.db,actor,userId,2,[])).rejects.toMatchObject({code:'FORBIDDEN'});
 await changeGlobalGrants(fixture.db,admin.actor,userId,2,[]);await expect(createCompany(fixture.db,actor,input,key)).rejects.toMatchObject({code:'FORBIDDEN'});
 await expect(changeGlobalGrants(fixture.db,admin.actor,userId,1,[])).rejects.toMatchObject({code:'VERSION_CONFLICT'});
});
it('preflight sees no unmapped projects and current schema rejects missing companies',async()=>{
 await expect(fixture.pool.query("INSERT INTO project(name) VALUES('Unmapped')")).rejects.toThrow();expect(await preflightBusiness(fixture.pool)).toEqual({projectsWithoutCompany:0,assignmentsWithoutContact:0});expect(await fixture.db.select().from(schema.project)).toHaveLength(0);
});

it('database rejects invalid RUT and client global grants',async()=>{
 await expect(fixture.db.insert(schema.company).values({name:'Bad',rut:'123456780'})).rejects.toThrow();
 const id=crypto.randomUUID();await fixture.db.insert(schema.user).values({id,name:'Client',email:'client@example.test'});await fixture.db.insert(schema.profile).values({userId:id,kind:'client',status:'active'});const [permission]=await fixture.db.select().from(schema.globalPermission);
 await expect(fixture.db.insert(schema.userGlobalPermission).values({userId:id,permissionId:permission!.id})).rejects.toThrow();
});

