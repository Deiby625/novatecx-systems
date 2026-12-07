import {beforeEach,afterEach,expect,it} from 'vitest';
import {isolatedDatabase} from '../helpers/isolated-database';
let fixture:Awaited<ReturnType<typeof isolatedDatabase>>;
beforeEach(async()=>{fixture=await isolatedDatabase();});afterEach(async()=>{await fixture?.close();});
async function company(rut='123456785'){return (await fixture.pool.query("INSERT INTO company(name,rut_normalized) VALUES ('Empresa',$1) RETURNING id",[rut])).rows[0].id as string;}
it('allows two external contacts with shared email without creating accounts',async()=>{
 const id=await company();await fixture.pool.query("INSERT INTO company_contact(company_id,name,email,external_area) VALUES ($1,'Uno','shared@example.test','Redes'),($1,'Dos','shared@example.test','Inmobiliaria')",[id]);
 expect((await fixture.pool.query('SELECT count(*)::int AS total FROM company_contact')).rows[0].total).toBe(2);expect((await fixture.pool.query('SELECT count(*)::int AS total FROM "user"')).rows[0].total).toBe(0);
});
it('rejects company reassignment and creation under archived company at database level',async()=>{
 const id=await company(),other=await company('111111111');const contact=(await fixture.pool.query("INSERT INTO company_contact(company_id,name) VALUES ($1,'Uno') RETURNING id",[id])).rows[0].id;
 await expect(fixture.pool.query('UPDATE company_contact SET company_id=$1 WHERE id=$2',[other,contact])).rejects.toThrow();
 await fixture.pool.query('UPDATE company SET archived_at=now() WHERE id=$1',[other]);await expect(fixture.pool.query("INSERT INTO company_contact(company_id,name) VALUES ($1,'Dos')",[other])).rejects.toThrow();
});

import {randomBytes} from 'node:crypto';
import {eq} from 'drizzle-orm';
import {schema} from '../../../../packages/database/src/client';
import {contactCreate} from '@novatecx/contracts';
import {browser,totp} from '../helpers/auth';
import {createAuth} from '../../src/auth/config';
import {authRoutes} from '../../src/auth/routes';
import {createApp} from '../../src/http/app';
import {contactsRoutes} from '../../src/modules/contacts/routes';
import {createContact,updateContact,archiveContact} from '../../src/modules/contacts/service';
import {archiveCompany} from '../../src/modules/companies/service';
import {globalGrants,changeGlobalGrants} from '../../src/modules/users/global-permissions';
import type {Actor} from '../../src/modules/users/service';
const options={origin:'http://localhost:3000',secret:randomBytes(32).toString('hex'),securitySecret:randomBytes(32).toString('hex'),encryptionKey:randomBytes(32).toString('hex'),sendReset:async()=>{}};
async function setup(){
 const auth=createAuth(fixture.db,options),app=createApp({...options,checkDatabase:async()=>{}});app.route('/',authRoutes(fixture.db,auth,options));app.route('/',contactsRoutes(fixture.db,auth));const password='Synthetic-password-2026!';
 const {user}=await auth.api.createUser({body:{name:'Admin',email:'admin@example.test',password}});await fixture.db.insert(schema.profile).values({userId:user.id,status:'active',globalRole:'admin'});
 const client=browser(app);await client.request('/api/auth/sign-in/email',{email:user.email,password});const enrollment=await (await client.request('/api/auth/two-factor/enable',{password})).json();await client.request('/api/auth/two-factor/verify-totp',{code:totp(enrollment.totpURI)});const [session]=await fixture.db.select().from(schema.session).where(eq(schema.session.userId,user.id));const actor:Actor={id:user.id,sessionId:session!.id,requestId:crypto.randomUUID()};return {actor,client,app};
}
it('paginates contacts, rejects company changes, detects concurrent updates and retries once',async()=>{
 const {actor,client,app}=await setup(),id=await company(),input=contactCreate.parse({companyId:id,name:'Ana',externalArea:'Redes',email:'ana@example.test'}),key=crypto.randomUUID();
 const rows=await Promise.all([createContact(fixture.db,actor,input,key),createContact(fixture.db,actor,input,key)]);expect(rows[0].id).toBe(rows[1].id);expect((await fixture.db.select().from(schema.user))).toHaveLength(1);
 const results=await Promise.allSettled([1,2].map(()=>updateContact(fixture.db,actor,rows[0].id,{version:1,position:'Supervisora externa'})));expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
 expect((await client.request('/api/v1/contacts/'+rows[0].id,{version:2,companyId:crypto.randomUUID()},'PATCH')).status).toBe(400);
 expect(await(await client.request('/api/v1/contacts?page=999&pageSize=10&companyId='+id)).json()).toMatchObject({total:1,page:1,items:[{name:'Ana',version:2}]});
 expect((await(await client.request('/api/v1/contacts?q=%25')).json()).total).toBe(0);expect((await client.request('/api/v1/contacts?pageSize=1000')).status).toBe(400);expect((await browser(app).request('/api/v1/contacts')).status).toBe(401);
 await archiveContact(fixture.db,actor,rows[0].id,2,true,crypto.randomUUID());await archiveContact(fixture.db,actor,rows[0].id,3,false,crypto.randomUUID());expect((await(await client.request('/api/v1/contacts')).json()).items[0].version).toBe(4);
});
it('serializes company archive against contact creation, archives children and never restores them implicitly',async()=>{
 const {actor}=await setup(),id=await company(),input=contactCreate.parse({companyId:id,name:'Contacto'});const existing=await createContact(fixture.db,actor,input,crypto.randomUUID());
 await Promise.allSettled([archiveCompany(fixture.db,actor,id,1,true,crypto.randomUUID()),createContact(fixture.db,actor,{...input,name:'Concurrente'},crypto.randomUUID())]);
 const children=await fixture.db.select().from(schema.companyContact);expect(children.every(c=>c.archivedAt!==null)).toBe(true);
 await expect(archiveContact(fixture.db,actor,existing.id,2,false,crypto.randomUUID())).rejects.toMatchObject({code:'INVALID_STATE'});
 await archiveCompany(fixture.db,actor,id,2,false,crypto.randomUUID());expect((await fixture.db.select().from(schema.companyContact)).every(c=>c.archivedAt!==null)).toBe(true);
 await archiveContact(fixture.db,actor,existing.id,2,false,crypto.randomUUID());
 expect((await fixture.db.select().from(schema.auditEvent)).some(e=>e.action==='contact.archived_with_company')).toBe(true);
});
it('requires explicit contact grants and company-read for creation; revocation blocks idempotent replay',async()=>{
 const {actor:admin}=await setup(),companyId=await company(),id=crypto.randomUUID(),sessionId=crypto.randomUUID();await fixture.db.insert(schema.user).values({id,name:'Staff',email:'staff@example.test'});await fixture.db.insert(schema.profile).values({userId:id,status:'active'});await fixture.db.insert(schema.session).values({id:sessionId,userId:id,token:crypto.randomUUID(),expiresAt:new Date(Date.now()+60000)});const actor={...admin,id,sessionId},input=contactCreate.parse({companyId,name:'Staff contact'});
 const catalog=await globalGrants(fixture.db,id),contactGrants=catalog.catalog.filter(p=>p.capability.startsWith('contacts.')).map(p=>p.id);await changeGlobalGrants(fixture.db,admin,id,1,contactGrants);
 await expect(createContact(fixture.db,actor,input,crypto.randomUUID())).rejects.toMatchObject({code:'FORBIDDEN'});
 await changeGlobalGrants(fixture.db,admin,id,2,[...contactGrants,catalog.catalog.find(p=>p.capability==='companies.read')!.id]);const key=crypto.randomUUID(),created=await createContact(fixture.db,actor,input,key);
 await changeGlobalGrants(fixture.db,admin,id,3,contactGrants);await updateContact(fixture.db,actor,created.id,{version:1,name:'Permitido sin directorio global'});
 await changeGlobalGrants(fixture.db,admin,id,4,[]);await expect(createContact(fixture.db,actor,input,key)).rejects.toMatchObject({code:'FORBIDDEN'});
});
