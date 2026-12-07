import {beforeEach,afterEach,it,expect} from 'vitest';
import {isolatedDatabase} from '../helpers/isolated-database';
let fixture:Awaited<ReturnType<typeof isolatedDatabase>>;
beforeEach(async()=>{fixture=await isolatedDatabase();});afterEach(async()=>{await fixture?.close();});
it('stores one immutable client link per company contact and rejects internal accounts',async()=>{
 const pool=fixture.pool;
 const company=(await pool.query("INSERT INTO company(name,rut_normalized) VALUES('Empresa','111111111') RETURNING id")).rows[0].id;
 const contact=(await pool.query("INSERT INTO company_contact(company_id,name) VALUES($1,'Contacto') RETURNING id",[company])).rows[0].id;
 const user=crypto.randomUUID();await pool.query('INSERT INTO "user"(id,name,email) VALUES($1,$2,$3)',[user,'Cliente','client@example.test']);await pool.query("INSERT INTO user_profile(user_id,kind,status) VALUES($1,'client','active')",[user]);
 await pool.query('INSERT INTO contact_client_link(contact_id,company_id,client_user_id) VALUES($1,$2,$3)',[contact,company,user]);
 await expect(pool.query('UPDATE contact_client_link SET client_user_id=$1 WHERE contact_id=$2',[crypto.randomUUID(),contact])).rejects.toThrow();
});

import {randomBytes} from 'node:crypto';
import {eq} from 'drizzle-orm';
import {schema} from '../../../../packages/database/src/client';
import {projectCreate} from '@novatecx/contracts';
import {browser,totp} from '../helpers/auth';
import {createAuth} from '../../src/auth/config';
import {authRoutes} from '../../src/auth/routes';
import {acceptInvitation} from '../../src/auth/invitations';
import {createApp} from '../../src/http/app';
import {contactClientRoutes} from '../../src/modules/contacts/client-routes';
import {inviteContactClient,linkContactClient,assignContactProject} from '../../src/modules/contacts/client-access';
import {archiveContact} from '../../src/modules/contacts/service';
import {createProject} from '../../src/modules/projects/service';
import {listClientProjects} from '../../src/modules/client-projects/repository';
import {decryptMessage} from '../../src/mail/crypto';
import {processMail} from '../../src/mail/worker';
const options={origin:'http://localhost:3000',secret:randomBytes(32).toString('hex'),securitySecret:randomBytes(32).toString('hex'),encryptionKey:randomBytes(32).toString('hex'),sendReset:async()=>{}};
async function setup(){
 const {db}=fixture,auth=createAuth(db,options),app=createApp({...options,checkDatabase:async()=>{}});app.route('/',authRoutes(db,auth,options));app.route('/',contactClientRoutes(db,auth,options));const password='Synthetic-password-2026!';
 const {user}=await auth.api.createUser({body:{name:'Admin',email:'admin@example.test',password}});await db.insert(schema.profile).values({userId:user.id,status:'active',globalRole:'admin'});
 const client=browser(app);await client.request('/api/auth/sign-in/email',{email:user.email,password});const enrollment=await(await client.request('/api/auth/two-factor/enable',{password})).json();await client.request('/api/auth/two-factor/verify-totp',{code:totp(enrollment.totpURI)});const [session]=await db.select().from(schema.session).where(eq(schema.session.userId,user.id));const actor={id:user.id,sessionId:session!.id,requestId:crypto.randomUUID()};
 const [company,other]=await db.insert(schema.company).values([{name:'Empresa',rut:'111111111'},{name:'Otra',rut:'123456785'}]).returning();const [area]=await db.insert(schema.area).values({code:'network',name:'Redes'}).returning();
 const project=await createProject(db,actor,projectCreate.parse({companyId:company!.id,name:'Proyecto',areaIds:[area!.id]}),crypto.randomUUID());const hidden=await createProject(db,actor,projectCreate.parse({companyId:other!.id,name:'Otro',areaIds:[area!.id]}),crypto.randomUUID());
 const [contact]=await db.insert(schema.companyContact).values({companyId:company!.id,name:'Cliente',email:'cliente@example.test'}).returning();return {actor,company:company!,other:other!,project,hidden,contact:contact!,client,auth};
}
async function token(){const [mail]=await fixture.db.select().from(schema.mailOutbox);const payload=decryptMessage(mail!.encryptedPayload!,options.encryptionKey) as {text:string};return /token=([a-f0-9]{64})/.exec(payload.text)![1]!;}
it('invites atomically and idempotently without exposing tokens; acceptance grants only assigned projects',async()=>{
 const {actor,contact,project}=await setup(),key=crypto.randomUUID(),input={version:1,projectIds:[project.id]};const results=await Promise.all([inviteContactClient(fixture.db,actor,contact.id,input,key,options),inviteContactClient(fixture.db,actor,contact.id,input,key,options)]);expect(results[0]).toEqual(results[1]);expect(JSON.stringify(results)).not.toMatch(/token|password|encrypted/);expect(await fixture.db.select().from(schema.contactClientLink)).toHaveLength(1);expect(await fixture.db.select().from(schema.mailOutbox)).toHaveLength(1);
 const id=results[0].userId,context={userId:id,kind:'client' as const,globalRole:'none' as const,authorizationVersion:1,memberships:[]};expect((await listClientProjects(fixture.db,context,{page:1,pageSize:10})).total).toBe(0);await acceptInvitation(fixture.db,await token(),'Client-password-2026!',options);expect((await listClientProjects(fixture.db,context,{page:1,pageSize:10})).items).toEqual([{id:project.id,title:'Proyecto'}]);
 await assignContactProject(fixture.db,actor,contact.id,project.id,{version:2,active:false},crypto.randomUUID());expect((await listClientProjects(fixture.db,context,{page:1,pageSize:10})).total).toBe(0);
});
it('rejects cross-company invitation, existing email and internal links with no partial side effects',async()=>{
 const {actor,contact,hidden,project}=await setup();await expect(inviteContactClient(fixture.db,actor,contact.id,{version:1,projectIds:[hidden.id]},crypto.randomUUID(),options)).rejects.toMatchObject({code:'INVALID_RELATION'});expect(await fixture.db.select().from(schema.user)).toHaveLength(1);expect(await fixture.db.select().from(schema.mailOutbox)).toHaveLength(0);
 await expect(linkContactClient(fixture.db,actor,contact.id,{version:1,clientUserId:actor.id},crypto.randomUUID())).rejects.toMatchObject({code:'INVALID_RELATION'});
 await fixture.db.update(schema.companyContact).set({email:'admin@example.test'});await expect(inviteContactClient(fixture.db,actor,contact.id,{version:1,projectIds:[project.id]},crypto.randomUUID(),options)).rejects.toMatchObject({code:'ACCOUNT_LINK_REQUIRED'});expect(await fixture.db.select().from(schema.contactClientLink)).toHaveLength(0);
});
it('links existing clients explicitly without automatic assignments, protects uniqueness and requires explicit regrant after restore',async()=>{
 const {actor,contact,project,hidden,auth}=await setup();const {user}=await auth.api.createUser({body:{name:'Existing client',email:'existing@example.test',password:'Existing-password-2026!'}});await fixture.db.insert(schema.profile).values({userId:user.id,kind:'client',status:'active'});
 await linkContactClient(fixture.db,actor,contact.id,{version:1,clientUserId:user.id},crypto.randomUUID());expect(await fixture.db.select().from(schema.clientProject)).toHaveLength(0);await expect(assignContactProject(fixture.db,actor,contact.id,hidden.id,{version:2,active:true},crypto.randomUUID())).rejects.toMatchObject({code:'NOT_FOUND'});
 await assignContactProject(fixture.db,actor,contact.id,project.id,{version:2,active:true},crypto.randomUUID());await archiveContact(fixture.db,actor,contact.id,3,true,crypto.randomUUID());expect((await fixture.db.select().from(schema.clientProject))[0]!.active).toBe(false);await archiveContact(fixture.db,actor,contact.id,4,false,crypto.randomUUID());expect((await fixture.db.select().from(schema.clientProject))[0]!.active).toBe(false);
 const [second]=await fixture.db.insert(schema.companyContact).values({name:'Second',companyId:contact.companyId}).returning();await expect(linkContactClient(fixture.db,actor,second!.id,{version:1,clientUserId:user.id},crypto.randomUUID())).rejects.toMatchObject({code:'ALREADY_LINKED'});
});
it('archive races acceptance safely, revokes invitation/outbox and does not send archived invitations',async()=>{
 const {actor,contact,project}=await setup();const response=await inviteContactClient(fixture.db,actor,contact.id,{version:1,projectIds:[project.id]},crypto.randomUUID(),options),invitationToken=await token();
 await Promise.allSettled([acceptInvitation(fixture.db,invitationToken,'Client-password-2026!',options),archiveContact(fixture.db,actor,contact.id,2,true,crypto.randomUUID())]);
 expect((await fixture.db.select().from(schema.companyContact))[0]!.archivedAt).not.toBeNull();expect((await fixture.db.select().from(schema.clientProject))[0]!.active).toBe(false);
 await expect(acceptInvitation(fixture.db,invitationToken,'Client-password-2026!',options)).rejects.toThrow();let sent=0;await processMail(fixture.db,options.encryptionKey,'test@example.test',async()=>{sent++;});expect(sent).toBe(0);expect((await listClientProjects(fixture.db,{userId:response.userId,kind:'client',globalRole:'none',authorizationVersion:1,memberships:[]},{page:1,pageSize:10})).total).toBe(0);
});
it('requires recent MFA, detects concurrent assignments and rechecks permissions on replay',async()=>{
 const {actor,contact,project}=await setup();const key=crypto.randomUUID(),input={version:1,projectIds:[project.id]};await fixture.db.update(schema.sessionAssurance).set({verifiedAt:new Date(Date.now()-1000000)});await expect(inviteContactClient(fixture.db,actor,contact.id,input,key,options)).rejects.toMatchObject({code:'REAUTHENTICATION_REQUIRED'});await fixture.db.update(schema.sessionAssurance).set({verifiedAt:new Date()});await inviteContactClient(fixture.db,actor,contact.id,input,key,options);
 const writes=await Promise.allSettled([true,false].map(active=>assignContactProject(fixture.db,actor,contact.id,project.id,{version:2,active},crypto.randomUUID())));expect(writes.filter(r=>r.status==='fulfilled')).toHaveLength(1);
 await fixture.db.update(schema.profile).set({globalRole:'none'}).where(eq(schema.profile.userId,actor.id));await expect(inviteContactClient(fixture.db,actor,contact.id,input,key,options)).rejects.toMatchObject({code:'FORBIDDEN'});
});
