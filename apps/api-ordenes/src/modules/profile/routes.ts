import {Hono} from 'hono';
import {and,eq,sql} from 'drizzle-orm';
import {profile,authSchema,area,membership,role,auditEvent} from '@novatecx/database';
import {profileUpdate} from '@novatecx/contracts';
import type {Database} from '../../../../../packages/database/src/client';
import type {Auth} from '../../auth/config';
import {loadAccessContext} from '../../authorization/context';
import {AccessDenied} from '../../authorization/policy';
import {assertMfa} from '../../auth/mfa-policy';
import {authenticated} from '../../auth/access';
export function profileRoutes(db:Database,auth:Auth){
 const app=new Hono();
 app.get('/api/v1/areas',async c=>{
  const {context}=await authenticated(db,auth,c.req.raw.headers);
  if(context.kind==='client')return c.json({items:[]});
  if(context.globalRole==='admin'||context.globalPermissions?.includes('projects.read_global'))return c.json({items:await db.select({id:area.id,code:area.code,name:area.name}).from(area).where(eq(area.active,true))});
  return c.json({items:await db.select({id:area.id,code:area.code,name:area.name}).from(area).innerJoin(membership,eq(membership.areaId,area.id)).where(and(eq(membership.userId,context.userId),eq(membership.active,true),eq(area.active,true)))});
 });
 app.get('/api/v1/me',async c=>{
  const session=await auth.api.getSession({headers:c.req.raw.headers});
  if(!session||Date.now()-session.session.createdAt.getTime()>86400000)throw new AccessDenied(401,'UNAUTHORIZED');
  const context=await loadAccessContext(db,session.user.id);
  let mfaRequired=false;
  try{await assertMfa(db,session.session.id,context.globalRole==='admin'||!!session.user.twoFactorEnabled);}catch(error){if(error instanceof AccessDenied)mfaRequired=true;else throw error;}
  const [person]=await db.select().from(profile).where(eq(profile.userId,context.userId));
  const labels=mfaRequired?[]:await db.select({areaId:area.id,areaName:area.name,roleCode:role.code}).from(membership).innerJoin(area,eq(area.id,membership.areaId)).innerJoin(role,eq(role.id,membership.roleId)).where(and(eq(membership.userId,context.userId),eq(membership.active,true),eq(area.active,true)));
  return c.json({user:{id:context.userId,name:session.user.name,email:session.user.email,kind:context.kind,status:'active',version:person?.version},memberships:mfaRequired?[]:context.memberships.map(m=>({...m,...labels.find(l=>l.areaId===m.areaId)})),globalPermissions:mfaRequired?[]:context.globalPermissions,globalRole:context.globalRole,authorizationVersion:context.authorizationVersion,mfaRequired,mfaEnrolled:!!session.user.twoFactorEnabled});
 });
 app.patch('/api/v1/me',async c=>{
  const session=await auth.api.getSession({headers:c.req.raw.headers});
  if(!session||Date.now()-session.session.createdAt.getTime()>86400000)throw new AccessDenied(401,'UNAUTHORIZED');
  const context=await loadAccessContext(db,session.user.id);
  await assertMfa(db,session.session.id,context.globalRole==='admin'||!!session.user.twoFactorEnabled);
  const parsed=profileUpdate.safeParse(await c.req.json());
  if(!parsed.success)return c.json({error:{code:'INVALID_INPUT'}},400);
  const result=await db.transaction(async tx=>{
   const [row]=await tx.select().from(profile).where(eq(profile.userId,context.userId)).for('update');
   if(row?.version!==parsed.data.version)return false;
   await tx.update(authSchema.user).set({name:parsed.data.name}).where(eq(authSchema.user.id,context.userId));
   await tx.update(profile).set({version:sql`${profile.version}+1`}).where(eq(profile.userId,context.userId));
   await tx.insert(auditEvent).values({actorId:context.userId,action:'profile.updated',targetType:'user',targetId:context.userId,outcome:'success',safeChanges:{fields:['name']},requestId:crypto.randomUUID()});
   return true;
  });
  return result?c.json({name:parsed.data.name,version:parsed.data.version+1}):c.json({error:{code:'CONFLICT'}},409);
 });
 return app;
}

