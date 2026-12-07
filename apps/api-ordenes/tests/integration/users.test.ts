import {randomBytes} from 'node:crypto';
import {beforeEach,afterEach,expect,it} from 'vitest';
import {eq} from 'drizzle-orm';
import {isolatedDatabase} from '../helpers/isolated-database';
import {browser,totp} from '../helpers/auth';
import {schema} from '../../../../packages/database/src/client';
import {createAuth} from '../../src/auth/config';
import {authRoutes} from '../../src/auth/routes';
import {usersRoutes} from '../../src/modules/users/routes';
import {profileRoutes} from '../../src/modules/profile/routes';
import {createApp} from '../../src/http/app';
import {inviteUser,resend,updateUser,changePermissions,type Actor} from '../../src/modules/users/service';
const options={origin:'http://localhost:3000',secret:randomBytes(32).toString('hex'),securitySecret:randomBytes(32).toString('hex'),encryptionKey:randomBytes(32).toString('hex'),sendReset:async()=>{}};
const password='Synthetic-password-2026!';
let fixture:Awaited<ReturnType<typeof isolatedDatabase>>;
beforeEach(async()=>{fixture=await isolatedDatabase();});afterEach(async()=>{await fixture?.close();});
async function setup(kind:'admin'|'none'='admin',email='admin@example.test'){
 const auth=createAuth(fixture.db,options),app=createApp({...options,checkDatabase:async()=>{}});
 app.route('/',authRoutes(fixture.db,auth,options));app.route('/',usersRoutes(fixture.db,auth,options));
 app.route('/',profileRoutes(fixture.db,auth));
 const {user}=await auth.api.createUser({body:{name:'Synthetic',email,password}});
 await fixture.db.insert(schema.profile).values({userId:user.id,status:'active',globalRole:kind});
 const client=browser(app);await client.request('/api/auth/sign-in/email',{email,password});
 const enrollment=await (await client.request('/api/auth/two-factor/enable',{password})).json();
 await client.request('/api/auth/two-factor/verify-totp',{code:totp(enrollment.totpURI)});
 const [session]=await fixture.db.select().from(schema.session).where(eq(schema.session.userId,user.id));
 const actor:Actor={id:user.id,sessionId:session!.id,requestId:'fixture-request'};
 return {auth,app,client,actor,user};
}
const invite={name:'New user',email:'new@example.test',kind:'internal' as const,globalRole:'none' as const,memberships:[]};
it('denies all administration endpoints to a non-administrator',async()=>{
 const {client}=await setup('none');
 for(const [path,method,body] of [
  ['/api/v1/users','GET',undefined],['/api/v1/users/other','GET',undefined],['/api/v1/access/catalog','GET',undefined],['/api/v1/audit-events','GET',undefined],
  ['/api/v1/invitations','POST',invite],['/api/v1/invitations/id/resend','POST',{}],['/api/v1/users/other/access','PATCH',{}],['/api/v1/users/other/status','PATCH',{}],['/api/v1/users/other/revoke-sessions','POST',{}],['/api/v1/access/roles/id/permissions','PUT',{}],
 ] as const)expect((await client.request(path,body,method)).status).toBe(403);
});
it('creates a single invitation/outbox on retry and rejects conflicting idempotency bodies',async()=>{
 const {actor,client}=await setup();const key=randomBytes(16).toString('hex');
 const results=await Promise.all([inviteUser(fixture.db,actor,invite,key,options),inviteUser(fixture.db,actor,invite,key,options)]);
 expect(results[0]).toEqual(results[1]);expect(await fixture.db.select().from(schema.invitation)).toHaveLength(1);expect(await fixture.db.select().from(schema.mailOutbox)).toHaveLength(1);
 await expect(inviteUser(fixture.db,actor,{...invite,name:'Different'},key,options)).rejects.toMatchObject({code:'IDEMPOTENCY_CONFLICT'});
 const users=await (await client.request('/api/v1/users?page=999&pageSize=10')).json();expect(users.total).toBe(2);expect(users.page).toBe(1);expect(users.items).toHaveLength(2);
 expect(JSON.stringify(users)).not.toMatch(/password|tokenHash|secret/);
 expect((await client.request('/api/v1/invitations',{...invite,role:'admin'})).status).toBe(400);
 const audit=await (await client.request('/api/v1/audit-events')).json();expect(audit.items[0].action).toBe('user.invited');
});
it.each(['access','status','mixed'] as const)('serializes concurrent admin changes (%s) and preserves an active administrator',async mode=>{
 const first=await setup();const second=await setup('admin','second@example.test');
 const outcomes=await Promise.allSettled([
  mode==='status'?updateUser(fixture.db,first.actor,first.user.id,'status',{version:1,status:'inactive'}):updateUser(fixture.db,first.actor,first.user.id,'access',{version:1,globalRole:'none',memberships:[]}),
  mode==='access'?updateUser(fixture.db,second.actor,second.user.id,'access',{version:1,globalRole:'none',memberships:[]}):updateUser(fixture.db,second.actor,second.user.id,'status',{version:1,status:'inactive'}),
 ]);
 expect(outcomes.filter(x=>x.status==='fulfilled')).toHaveLength(1);
 const profiles=await fixture.db.select().from(schema.profile);expect(profiles.filter(p=>p.status==='active'&&p.globalRole==='admin')).toHaveLength(1);
});
it('rejects a concurrent stale write without duplicate audit or version increments',async()=>{
 const admin=await setup(),staff=await setup('none','version@example.test');
 const outcomes=await Promise.allSettled([1,2].map(()=>updateUser(fixture.db,admin.actor,staff.user.id,'status',{version:1,status:'inactive'})));
 expect(outcomes.filter(x=>x.status==='fulfilled')).toHaveLength(1);
 for(const result of outcomes)if(result.status==='rejected')expect(result.reason).toMatchObject({code:'VERSION_CONFLICT'});
 const [profile]=await fixture.db.select().from(schema.profile).where(eq(schema.profile.userId,staff.user.id));
 expect(profile).toMatchObject({status:'inactive',version:2});
 expect((await fixture.db.select().from(schema.auditEvent)).filter(event=>event.targetId===staff.user.id)).toHaveLength(1);
});
it('rejects stale versions and incompatible area roles without partial mutation',async()=>{
 const {actor,user}=await setup();
 await expect(updateUser(fixture.db,actor,user.id,'status',{version:999,status:'inactive'})).rejects.toMatchObject({code:'VERSION_CONFLICT'});
 await expect(inviteUser(fixture.db,actor,{...invite,memberships:[{areaId:crypto.randomUUID(),roleCode:'technician'}]},randomBytes(16).toString('hex'),options)).rejects.toMatchObject({code:'INVALID_AREA_ROLE'});
 expect(await fixture.db.select().from(schema.user)).toHaveLength(1);
 expect(await fixture.db.select().from(schema.mailOutbox)).toHaveLength(0);
});
it('updates authorization versions for every user of a shared role',async()=>{
 const {actor}=await setup();const staff=await setup('none','role-first@example.test'),other=await setup('none','role-second@example.test');
 const [a]=await fixture.db.insert(schema.area).values({code:'networks',name:'Redes'}).returning();
 const [r]=await fixture.db.insert(schema.role).values({code:'supervisor',scope:'operational'}).returning();
 const [p]=await fixture.db.insert(schema.permission).values({module:'projects',action:'read'}).returning();
 await fixture.db.insert(schema.areaRole).values({areaId:a!.id,roleId:r!.id});await fixture.db.insert(schema.membership).values([staff,other].map(person=>({userId:person.user.id,areaId:a!.id,roleId:r!.id})));
 await changePermissions(fixture.db,actor,r!.id,1,[p!.id]);
 for(const person of [staff,other]){
  const response=await person.client.request('/api/v1/me');expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({authorizationVersion:2,memberships:[{permissions:['projects.read']}]});
 }
 await changePermissions(fixture.db,actor,r!.id,2,[]);
 for(const person of [staff,other]){
  const response=await person.client.request('/api/v1/me');expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({authorizationVersion:3,memberships:[{permissions:[]}]});
 }
 await expect(changePermissions(fixture.db,actor,r!.id,1,[])).rejects.toMatchObject({code:'VERSION_CONFLICT'});
});
it('revokes open sessions on deactivation and rejects privilege fields on own profile',async()=>{
 const admin=await setup();const staff=await setup('none','staff@example.test');
 expect((await staff.client.request('/api/v1/me',{name:'Escalation',version:1,globalRole:'admin'},'PATCH')).status).toBe(400);
 expect((await staff.client.request('/api/v1/me')).status).toBe(200);
 expect((await admin.client.request('/api/v1/users/'+staff.user.id+'/status',{version:1,status:'inactive'},'PATCH')).status).toBe(200);
 expect((await staff.client.request('/api/v1/me')).status).toBe(401);
 expect((await staff.client.request('/api/auth/list-sessions')).status).toBe(401);
});
it('requires recent MFA for administrative writes and does not partially change access',async()=>{
 const {actor,user}=await setup();
 await fixture.db.update(schema.sessionAssurance).set({verifiedAt:new Date(Date.now()-16*60000)});
 await expect(updateUser(fixture.db,actor,user.id,'access',{version:1,globalRole:'admin',memberships:[]})).rejects.toMatchObject({code:'REAUTHENTICATION_REQUIRED'});
 expect((await fixture.db.select().from(schema.profile))[0]!.version).toBe(1);
});
it('resends idempotently while revoking the previous invitation',async()=>{
 const {actor}=await setup();await inviteUser(fixture.db,actor,invite,randomBytes(16).toString('hex'),options);
 const [original]=await fixture.db.select().from(schema.invitation);const key=randomBytes(16).toString('hex');
 const first=await resend(fixture.db,actor,original!.id,key,options);const retry=await resend(fixture.db,actor,original!.id,key,options);expect(retry).toEqual(first);
 const invitations=await fixture.db.select().from(schema.invitation);expect(invitations.filter(i=>i.state==='pending')).toHaveLength(1);expect(invitations.filter(i=>i.state==='revoked')).toHaveLength(1);
 expect(await fixture.db.select().from(schema.mailOutbox)).toHaveLength(2);
});

it('revokes target sessions through the admin endpoint without revoking the administrator',async()=>{
 const admin=await setup();const staff=await setup('none','revoke@example.test');
 expect((await staff.client.request('/api/v1/me')).status).toBe(200);
 expect((await admin.client.request('/api/v1/users/'+staff.user.id+'/revoke-sessions',{})).status).toBe(204);
 expect((await staff.client.request('/api/v1/me')).status).toBe(401);
 expect((await staff.client.request('/api/auth/get-session')).status).toBe(401);
 expect((await admin.client.request('/api/v1/users')).status).toBe(200);
 expect((await admin.client.request('/api/v1/audit-events')).status).toBe(200);
});

it('applies admin demotion immediately to the same open session',async()=>{
 const first=await setup();const second=await setup('admin','remaining@example.test');
 expect((await second.client.request('/api/v1/users/'+first.user.id+'/access',{version:1,globalRole:'none',memberships:[]},'PATCH')).status).toBe(200);
 expect((await first.client.request('/api/v1/users')).status).toBe(403);
 expect((await first.client.request('/api/v1/access/catalog')).status).toBe(403);
 expect((await first.client.request('/api/v1/audit-events')).status).toBe(403);
 expect((await second.client.request('/api/v1/users')).status).toBe(200);
});

it('denies every admin route without a session or without completed MFA',async()=>{
 const {app,client}=await setup();
 await fixture.db.delete(schema.sessionAssurance);
 const anonymous=browser(app);
 for(const [path,method,body] of [
  ['/api/v1/users','GET',undefined],['/api/v1/users/other','GET',undefined],['/api/v1/access/catalog','GET',undefined],['/api/v1/audit-events','GET',undefined],
  ['/api/v1/invitations','POST',invite],['/api/v1/invitations/id/resend','POST',{}],['/api/v1/users/other/access','PATCH',{}],['/api/v1/users/other/status','PATCH',{}],['/api/v1/users/other/revoke-sessions','POST',{}],['/api/v1/access/roles/id/permissions','PUT',{}],
 ] as const){
  expect((await anonymous.request(path,body,method)).status).toBe(401);
  expect((await client.request(path,body,method)).status).toBe(403);
 }
 expect(await fixture.db.select().from(schema.auditEvent)).toHaveLength(0);
});

it('accepts every documented administration route with fresh MFA and valid payloads',async()=>{
 const {client}=await setup();const staff=await setup('none','http-target@example.test');
 const created=await client.request('/api/v1/invitations',invite,'POST',{'idempotency-key':randomBytes(16).toString('hex')});
 expect(created.status).toBe(201);
 const invitation=await created.json();
 expect((await client.request('/api/v1/invitations/'+invitation.invitationId+'/resend',{},'POST',{'idempotency-key':randomBytes(16).toString('hex')})).status).toBe(202);
 expect((await client.request('/api/v1/users')).status).toBe(200);
 expect((await client.request('/api/v1/users/'+staff.user.id)).status).toBe(200);
 expect((await client.request('/api/v1/users/'+staff.user.id+'/access',{version:1,globalRole:'none',memberships:[]},'PATCH')).status).toBe(200);
 expect((await client.request('/api/v1/users/'+staff.user.id+'/status',{version:2,status:'inactive'},'PATCH')).status).toBe(200);
 expect((await client.request('/api/v1/users/'+staff.user.id+'/revoke-sessions',{})).status).toBe(204);
 const [role]=await fixture.db.insert(schema.role).values({code:'technician',scope:'operational'}).returning();
 const [permission]=await fixture.db.insert(schema.permission).values({module:'projects',action:'read'}).returning();
 expect((await client.request('/api/v1/access/catalog')).status).toBe(200);
 expect((await client.request('/api/v1/access/roles/'+role!.id+'/permissions',{version:1,permissionIds:[permission!.id]},'PUT')).status).toBe(200);
 const audit=await client.request('/api/v1/audit-events');expect(audit.status).toBe(200);
 const events=await audit.json();expect(events.total).toBe(6);
 expect(JSON.stringify(events)).not.toMatch(/password|tokenHash|encryptedPayload|session_token/);
});
