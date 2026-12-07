import {randomBytes} from 'node:crypto';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {eq} from 'drizzle-orm';
import {isolatedDatabase} from '../helpers/isolated-database';
import {schema} from '../../../../packages/database/src/client';
import {createAuth} from '../../src/auth/config';
import {authRoutes} from '../../src/auth/routes';
import {profileRoutes} from '../../src/modules/profile/routes';
import {createApp} from '../../src/http/app';
import {browser} from '../helpers/auth';

let fixture:Awaited<ReturnType<typeof isolatedDatabase>>;
const password='Synthetic-password-2026!';
beforeEach(async()=>{fixture=await isolatedDatabase();});
afterEach(async()=>{await fixture?.close();});
async function setup(status:'active'|'pending'|'inactive'='active'){
 const options={origin:'https://auth.example.test',secret:randomBytes(32).toString('hex'),securitySecret:randomBytes(32).toString('hex'),production:true,sendReset:vi.fn<(email:string,url:string)=>Promise<void>>().mockResolvedValue(undefined)};
 const auth=createAuth(fixture.db,options),app=createApp({...options,checkDatabase:async()=>{}});
 app.route('/',authRoutes(fixture.db,auth,options));app.route('/',profileRoutes(fixture.db,auth));
 const {user}=await auth.api.createUser({body:{name:'Contract',email:'contract@example.test',password}});
 await fixture.db.insert(schema.profile).values({userId:user.id,status});
 return {client:browser(app,options.origin),user,options};
}
it('keeps public signup and native administration routes closed',async()=>{
 const {client,user}=await setup();
 for(const path of ['sign-up/email','admin/create-user','admin/set-role','admin/ban-user','update-user','two-factor/disable']){
  expect((await client.request('/api/auth/'+path,{email:'attack@example.test',password,userId:user.id,role:'admin'})).status).toBe(404);
 }
 expect(await fixture.db.select().from(schema.user)).toHaveLength(1);
 expect((await fixture.db.select().from(schema.profile))[0]).toMatchObject({globalRole:'none',status:'active'});
});
it('sets production cookie attributes and refuses a tampered cookie',async()=>{
 const {client,user}=await setup();const response=await client.request('/api/auth/sign-in/email',{email:user.email,password});
 expect(response.status).toBe(200);
 const cookie=response.headers.getSetCookie().find(value=>value.startsWith('__Secure-better-auth.session_token='));
 expect(cookie).toMatch(/HttpOnly/);expect(cookie).toMatch(/Secure/);expect(cookie).toMatch(/SameSite=Lax/);
 expect(response.headers.get('cache-control')).toBe('no-store');
 expect((await client.request('/api/v1/me',undefined,'GET',{cookie:'__Secure-better-auth.session_token=tampered'})).status).toBe(401);
});
it.each(['expires','absolute'] as const)('rejects %s session expiry in business and native routes',async mode=>{
 const {client,user}=await setup();await client.request('/api/auth/sign-in/email',{email:user.email,password});
 await fixture.db.update(schema.session).set(mode==='expires'?{expiresAt:new Date(Date.now()-1000)}:{createdAt:new Date(Date.now()-25*3600000),expiresAt:new Date(Date.now()+3600000)}).where(eq(schema.session.userId,user.id));
 for(const path of ['/api/v1/me','/api/auth/get-session','/api/auth/list-sessions'])expect((await client.request(path)).status).toBe(401);
});
it.each(['pending','inactive'] as const)('does not enumerate or send recovery for a %s account',async status=>{
 const {client,user,options}=await setup(status);
 const blocked=await client.request('/api/auth/sign-in/email',{email:user.email,password});
 const absent=await client.request('/api/auth/sign-in/email',{email:'absent@example.test',password});
 expect(blocked.status).toBe(401);expect(await blocked.json()).toEqual(await absent.json());
 const reset=await client.request('/api/auth/request-password-reset',{email:user.email});
 const unknown=await client.request('/api/auth/request-password-reset',{email:'absent@example.test'});
 expect(reset.status).toBe(200);expect(await reset.json()).toEqual(await unknown.json());expect(options.sendReset).not.toHaveBeenCalled();
 expect((await fixture.db.select().from(schema.profile))[0]).toMatchObject({status});
 expect(await fixture.db.select().from(schema.session)).toHaveLength(0);
});
it.each(['pending','inactive'] as const)('an earlier reset link cannot activate a now %s account',async status=>{
 const {client,user,options}=await setup();
 expect((await client.request('/api/auth/request-password-reset',{email:user.email})).status).toBe(200);
 const token=new URL(options.sendReset.mock.calls[0]![1]).pathname.split('/').at(-1)!;
 await fixture.db.update(schema.profile).set({status}).where(eq(schema.profile.userId,user.id));
 const response=await client.request('/api/auth/reset-password',{token,newPassword:password+'new'});
 expect(response.status).toBe(200);
 expect((await fixture.db.select().from(schema.profile))[0]).toMatchObject({status});
 expect((await client.request('/api/auth/sign-in/email',{email:user.email,password:password+'new'})).status).toBe(401);
 expect(await fixture.db.select().from(schema.session)).toHaveLength(0);
});
