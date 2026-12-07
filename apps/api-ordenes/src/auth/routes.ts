import {Hono} from 'hono';
import {eq} from 'drizzle-orm';
import {clientAddress} from '../http/proxy';
import {profile,authSchema} from '@novatecx/database';
import type {Database} from '../../../../packages/database/src/client';
import {sessionAssurance} from '../../../../packages/database/src/schema/invitations';
import {createAuth,type Auth} from './config';
import {consumeLimit,limitLoginFailures,RateLimited} from './rate-limit';
import {acceptInvitation,InvalidInvitation} from './invitations';
import {authenticated} from './access';
import {AccessDenied} from '../authorization/policy';
import {logEvent} from '../observability/logger';

const postPaths=new Set(['/sign-in/email','/sign-out','/request-password-reset','/reset-password','/change-password','/revoke-session','/revoke-sessions','/two-factor/enable','/two-factor/verify-totp','/two-factor/verify-backup-code','/two-factor/generate-backup-codes']);
const getPaths=new Set(['/get-session','/list-sessions']);
const recoveryResponse={status:true,message:'Si la cuenta está habilitada, recibirás instrucciones.'};
function mergedCookies(request:Headers,response:Headers){
 const cookies=new Map((request.get('cookie')??'').split(';').filter(Boolean).map(item=>{const i=item.indexOf('=');return [item.slice(0,i).trim(),item.slice(i+1)] as const;}));
 for(const cookie of response.getSetCookie()){const item=cookie.split(';')[0];if(!item)continue;const i=item.indexOf('=');cookies.set(item.slice(0,i),item.slice(i+1));}
 return new Headers({cookie:[...cookies].map(([k,v])=>k+'='+v).join('; ')});
}
export function authRoutes(db:Database,auth:Auth,options:Parameters<typeof createAuth>[1]&{securitySecret:string;proxySecret?:string|undefined}){
 const app=new Hono();
 app.post('/api/v1/invitations/accept',async c=>{
  try{
   const body:unknown=await c.req.json();
   if(!body||typeof body!=='object'||!('token' in body)||!('password' in body)||typeof body.token!=='string'||typeof body.password!=='string')return c.json({error:{code:'INVALID_INVITATION'}},400);
   const ip=clientAddress(c,options.proxySecret);
   await consumeLimit(db,options.securitySecret,'invite-ip:'+ip,20,900);
   await consumeLimit(db,options.securitySecret,'invite-token:'+ip+':'+body.token,10,900);
   return c.json(await acceptInvitation(db,body.token,body.password,options));
  }catch(error){
   if(error instanceof RateLimited){c.header('Retry-After',String(error.retryAfter));return c.json({error:{code:'RATE_LIMITED'}},429);}
   if(error instanceof InvalidInvitation||error instanceof SyntaxError)return c.json({error:{code:'INVALID_INVITATION'}},400);
   return c.json({error:{code:'SERVICE_UNAVAILABLE'}},503);
  }
 });
 app.on(['GET','POST'],'/api/auth/*',async c=>{
  const path=new URL(c.req.url).pathname.slice('/api/auth'.length);
  const resetCallback=c.req.method==='GET'&&/^\/reset-password\/[A-Za-z0-9_-]+$/.test(path);
  if(!resetCallback&&!(c.req.method==='GET'?getPaths:postPaths).has(path))return c.json({code:'NOT_FOUND'},404);
  let body:Record<string,unknown>={};
  if(c.req.method==='POST'){
   try{body=await c.req.raw.clone().json();}catch{return c.json({code:'INVALID_INPUT'},400);}
   if(!body||typeof body!=='object'||Array.isArray(body))return c.json({code:'INVALID_INPUT'},400);
   if(body.trustDevice===true||body.method==='otp')return c.json({code:'FORBIDDEN'},403);
  }
  const ip=clientAddress(c,options.proxySecret);
  try{
   await consumeLimit(db,options.securitySecret,'auth:'+ip,100,60);
   if(path==='/two-factor/generate-backup-codes'){
    await authenticated(db,auth,c.req.raw.headers,{recent:true});
    const current=await auth.api.getSession({headers:c.req.raw.headers});
    if(!current?.user.twoFactorEnabled)return c.json({code:'MFA_REQUIRED'},403);
   }
   const protectedPaths=new Set(['/get-session','/list-sessions','/change-password','/revoke-session','/revoke-sessions','/two-factor/enable']);
   if(protectedPaths.has(path)){
    const {session}=await authenticated(db,auth,c.req.raw.headers,{allowPendingMfa:path==='/get-session'||path==='/two-factor/enable'});
    if(path==='/two-factor/enable'&&session.user.twoFactorEnabled)return c.json({code:'MFA_ALREADY_ENABLED'},403);
   }
   if(path==='/two-factor/verify-totp'||path==='/two-factor/verify-backup-code'){
    await consumeLimit(db,options.securitySecret,'mfa:'+ip,20,900);
    const current=await auth.api.getSession({headers:c.req.raw.headers});
    if(current){
     await authenticated(db,auth,c.req.raw.headers,{allowPendingMfa:true});
     await consumeLimit(db,options.securitySecret,'mfa-session:'+current.session.id,5,900);
    }
   }
   if(path==='/request-password-reset'){
    const email=String(body.email).trim().toLowerCase();
    await consumeLimit(db,options.securitySecret,'reset:'+ip,20,3600);
    await consumeLimit(db,options.securitySecret,'reset-email:'+email,3,3600);
    const [user]=await db.select({status:profile.status}).from(authSchema.user).innerJoin(profile,eq(profile.userId,authSchema.user.id)).where(eq(authSchema.user.email,email));
    if(!user||user.status!=='active')return c.json(recoveryResponse);
   }
   const response=path==='/sign-in/email'
    ?await limitLoginFailures(db,options.securitySecret,ip,String(body.email),()=>auth.handler(c.req.raw))
    :await auth.handler(c.req.raw);
   if(response.status>=500){logEvent({level:'error',event:'auth_service_unavailable',status:503});return c.json({code:'SERVICE_UNAVAILABLE'},503);}
   if(path==='/request-password-reset'&&response.ok)return c.json(recoveryResponse);
   if(response.ok&&['/two-factor/verify-totp','/two-factor/verify-backup-code'].includes(path)){
    const verified=await auth.api.getSession({headers:mergedCookies(c.req.raw.headers,response.headers)});
    if(verified?.user.twoFactorEnabled){
     await db.insert(sessionAssurance).values({sessionId:verified.session.id,verifiedAt:new Date()}).onConflictDoUpdate({target:sessionAssurance.sessionId,set:{verifiedAt:new Date()}});
    }
   }
   if(path==='/sign-in/email'&&!response.ok)return c.json({code:'INVALID_CREDENTIALS',message:'No se pudo iniciar sesión con esas credenciales.'},401);
   return response;
  }catch(error){
   if(error instanceof AccessDenied)return c.json({code:error.code},error.status);
   if(error instanceof RateLimited){c.header('Retry-After',String(error.retryAfter));return c.json({code:'RATE_LIMITED'},429);}
   logEvent({level:'error',event:'auth_service_unavailable',status:503});
   return c.json({code:'SERVICE_UNAVAILABLE'},503);
  }
 });
 return app;
}
