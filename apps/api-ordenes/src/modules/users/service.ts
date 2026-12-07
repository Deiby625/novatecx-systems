import {createHash,randomBytes} from 'node:crypto';
import {and,eq,inArray,sql} from 'drizzle-orm';
import {z} from 'zod';
import {schema,type Database} from '../../../../../packages/database/src/client';
import {invitationInput,accessUpdate,statusUpdate,userList} from '@novatecx/contracts';
import {AccessDenied} from '../../authorization/policy';
import {createAuth} from '../../auth/config';
import {queueMail} from '../../mail/worker';
import {assertMfa} from '../../auth/mfa-policy';
export type Actor={id:string;sessionId:string;requestId:string};
export type UserOptions=Parameters<typeof createAuth>[1]&{encryptionKey:string};
export type InviteInput=z.infer<typeof invitationInput>;
export const bad=(code='INVALID_INPUT')=>new AccessDenied(400,code);
export async function lockAccess(db:Database){
 await db.execute(sql`SELECT pg_advisory_xact_lock(736202)`);
 await db.insert(schema.bootstrapGuard).values({id:1}).onConflictDoNothing();
 await db.select().from(schema.bootstrapGuard).where(eq(schema.bootstrapGuard.id,1)).for('update');
}
export async function audit(db:Database,actor:Actor,action:string,targetId:string,safeChanges:unknown={}){
 await db.insert(schema.auditEvent).values({actorId:actor.id,action,targetType:'user',targetId,outcome:'success',safeChanges,requestId:actor.requestId});
}
export async function checkActor(db:Database,actor:Actor){
 const [person]=await db.select().from(schema.profile).where(eq(schema.profile.userId,actor.id));
 const [session]=await db.select().from(schema.session).where(and(eq(schema.session.id,actor.sessionId),eq(schema.session.userId,actor.id)));
 if(!session||session.expiresAt.getTime()<=Date.now()||Date.now()-session.createdAt.getTime()>86400000||person?.status!=='active')throw new AccessDenied(401,'UNAUTHORIZED');
 if(person.globalRole!=='admin')throw new AccessDenied(403,'FORBIDDEN');
 await assertMfa(db,actor.sessionId,true,true);
}
async function assignments(db:Database,items:InviteInput['memberships']){
 const allowed=await db.select({areaId:schema.areaRole.areaId,roleId:schema.role.id,roleCode:schema.role.code}).from(schema.areaRole).innerJoin(schema.role,eq(schema.role.id,schema.areaRole.roleId)).innerJoin(schema.area,eq(schema.area.id,schema.areaRole.areaId)).where(eq(schema.area.active,true));
 return items.map(item=>{const match=allowed.find(a=>a.areaId===item.areaId&&a.roleCode===item.roleCode);if(!match)throw bad('INVALID_AREA_ROLE');return {areaId:match.areaId,roleId:match.roleId};});
}
export async function issue(db:Database,userId:string,email:string,options:UserOptions){
 await db.update(schema.invitation).set({state:'revoked'}).where(and(eq(schema.invitation.userId,userId),eq(schema.invitation.state,'pending')));
 const token=randomBytes(32).toString('hex');const expiresAt=new Date(Date.now()+86400000);
 const [invitation]=await db.insert(schema.invitation).values({userId,tokenHash:createHash('sha256').update(token).digest('hex'),expiresAt}).returning({id:schema.invitation.id});
 await queueMail(db,options.encryptionKey,email,'Tu acceso a Novatecx Systems',`Activa tu cuenta: ${options.origin}/aceptar-invitacion?token=${token}\nEste enlace vence en 24 horas.`,expiresAt,invitation!.id);
 return {userId,invitationId:invitation!.id,status:'pending',delivery:'queued'};
}
export async function inviteUser(db:Database,actor:Actor,input:InviteInput,key:string,options:UserOptions){
 if(!/^[A-Za-z0-9_-]{16,100}$/.test(key))throw bad('IDEMPOTENCY_KEY_REQUIRED');
 return db.transaction(async transaction=>{
  const tx=transaction as unknown as Database;await lockAccess(tx);await checkActor(tx,actor);
  const hash=createHash('sha256').update(JSON.stringify(input)).digest('hex');
  const [prior]=await tx.select().from(schema.idempotencyRequest).where(and(eq(schema.idempotencyRequest.actorId,actor.id),eq(schema.idempotencyRequest.key,key)));
  if(prior&&prior.expiresAt.getTime()>Date.now()){
   if(prior.requestHash!==hash)throw new AccessDenied(409,'IDEMPOTENCY_CONFLICT');
   return prior.responseSafe;
  }
  const response=await provisionPendingUser(tx,input,options);const user={id:response.userId};
  await audit(tx,actor,'user.invited',user.id,{kind:input.kind,globalRole:input.globalRole});
  await tx.insert(schema.idempotencyRequest).values({actorId:actor.id,key,requestHash:hash,state:'complete',responseSafe:response,expiresAt:new Date(Date.now()+86400000)}).onConflictDoUpdate({target:[schema.idempotencyRequest.actorId,schema.idempotencyRequest.key],set:{requestHash:hash,state:'complete',responseSafe:response,expiresAt:new Date(Date.now()+86400000)}});
  return response;
 });
}
export async function resend(db:Database,actor:Actor,id:string,key:string,options:UserOptions){
 if(!/^[A-Za-z0-9_-]{16,100}$/.test(key))throw bad('IDEMPOTENCY_KEY_REQUIRED');
 return db.transaction(async transaction=>{const tx=transaction as unknown as Database;await lockAccess(tx);await checkActor(tx,actor);
  const hash=createHash('sha256').update('resend:'+id).digest('hex');
  const [prior]=await tx.select().from(schema.idempotencyRequest).where(and(eq(schema.idempotencyRequest.actorId,actor.id),eq(schema.idempotencyRequest.key,key)));
  if(prior&&prior.expiresAt.getTime()>Date.now()){if(prior.requestHash!==hash)throw new AccessDenied(409,'IDEMPOTENCY_CONFLICT');return prior.responseSafe;}
  const [record]=await tx.select().from(schema.invitation).where(eq(schema.invitation.id,id));if(!record)throw new AccessDenied(404,'NOT_FOUND');
  const [person]=await tx.select().from(schema.profile).where(eq(schema.profile.userId,record.userId));
  if(person?.status!=='pending')throw new AccessDenied(409,'NOT_PENDING');
  const [user]=await tx.select().from(schema.user).where(eq(schema.user.id,record.userId));
  const response=await issue(tx,record.userId,user!.email,options);await audit(tx,actor,'invitation.resent',record.userId);
  await tx.insert(schema.idempotencyRequest).values({actorId:actor.id,key,requestHash:hash,state:'complete',responseSafe:response,expiresAt:new Date(Date.now()+86400000)}).onConflictDoUpdate({target:[schema.idempotencyRequest.actorId,schema.idempotencyRequest.key],set:{requestHash:hash,state:'complete',responseSafe:response,expiresAt:new Date(Date.now()+86400000)}});
  return response;
 });
}
export async function userDetail(db:Database,id:string){
 const [person]=await db.select({id:schema.user.id,name:schema.user.name,email:schema.user.email,kind:schema.profile.kind,status:schema.profile.status,globalRole:schema.profile.globalRole,version:schema.profile.version,createdAt:schema.user.createdAt}).from(schema.user).innerJoin(schema.profile,eq(schema.profile.userId,schema.user.id)).where(eq(schema.user.id,id));
 if(!person)throw new AccessDenied(404,'NOT_FOUND');
 const memberships=await db.select({areaId:schema.area.id,areaName:schema.area.name,roleCode:schema.role.code}).from(schema.membership).innerJoin(schema.area,eq(schema.area.id,schema.membership.areaId)).innerJoin(schema.role,eq(schema.role.id,schema.membership.roleId)).where(and(eq(schema.membership.userId,id),eq(schema.membership.active,true)));
 const [invitation]=await db.select({id:schema.invitation.id,state:schema.invitation.state,delivery:schema.mailOutbox.state}).from(schema.invitation).leftJoin(schema.mailOutbox,eq(schema.mailOutbox.invitationId,schema.invitation.id)).where(and(eq(schema.invitation.userId,id),eq(schema.invitation.state,'pending')));
 return {...person,memberships,invitation:invitation??null};
}
export async function listUsers(db:Database,query:z.infer<typeof userList>){
 return db.transaction(async tx=>{
  const filters=[sql`true`];
  if(query.q){const pattern='%'+query.q.replace(/[\\%_]/g,'\\$&')+'%';filters.push(sql`(u.name ILIKE ${pattern} OR u.email ILIKE ${pattern})`);}
  if(query.status)filters.push(sql`p.status=${query.status}`);
  if(query.areaId||query.role)filters.push(sql`EXISTS(SELECT 1 FROM membership m JOIN role r ON r.id=m.role_id WHERE m.user_id=u.id AND m.active=true ${query.areaId?sql`AND m.area_id=${query.areaId}`:sql``} ${query.role?sql`AND r.code=${query.role}`:sql``})`);
  const where=sql.join(filters,sql` AND `);
  const counts=await tx.execute(sql`SELECT count(*)::int AS total FROM "user" u JOIN user_profile p ON p.user_id=u.id WHERE ${where}`);
  const total=Number(counts.rows[0]!.total),totalPages=Math.ceil(total/query.pageSize),page=Math.min(query.page,Math.max(1,totalPages));
  const sort=query.sort==='name'?sql`lower(u.name)`:sql`u.created_at`,direction=query.direction==='asc'?sql`ASC`:sql`DESC`;
  // Resolve the page before relationship lookups: skipped rows must not load memberships/invitations.
  const pageSort=query.sort==='name'?sql`lower(page_rows.name)`:sql`page_rows."createdAt"`;
  const rows=await tx.execute(sql`WITH page_rows AS MATERIALIZED (
   SELECT u.id,u.name,u.email,p.kind,p.status,p.global_role AS "globalRole",p.version,u.created_at AS "createdAt"
   FROM "user" u JOIN user_profile p ON p.user_id=u.id WHERE ${where} ORDER BY ${sort} ${direction},u.id ASC LIMIT ${query.pageSize} OFFSET ${(page-1)*query.pageSize}
  ) SELECT page_rows.*,
   COALESCE((SELECT json_agg(json_build_object('areaId',a.id,'areaName',a.name,'roleCode',r.code) ORDER BY a.name) FROM membership m JOIN area a ON a.id=m.area_id JOIN role r ON r.id=m.role_id WHERE m.user_id=page_rows.id AND m.active=true),'[]'::json) AS memberships,
   (SELECT json_build_object('id',i.id,'state',i.state) FROM invitation i WHERE i.user_id=page_rows.id AND i.state='pending' LIMIT 1) AS invitation
   FROM page_rows ORDER BY ${pageSort} ${direction},page_rows.id ASC`);
  return {items:rows.rows,total,totalPages,page,pageSize:query.pageSize};
 },{isolationLevel:'repeatable read',accessMode:'read only'});
}
export async function updateUser(db:Database,actor:Actor,id:string,operation:'access'|'status',input:z.infer<typeof accessUpdate>|z.infer<typeof statusUpdate>){
 return db.transaction(async transaction=>{const tx=transaction as unknown as Database;await lockAccess(tx);await checkActor(tx,actor);
  const [person]=await tx.select().from(schema.profile).where(eq(schema.profile.userId,id)).for('update');if(!person)throw new AccessDenied(404,'NOT_FOUND');
  if(person.version!==input.version)throw new AccessDenied(409,'VERSION_CONFLICT');
  let newRole=person.globalRole,newStatus=person.status;
  if('globalRole' in input)newRole=input.globalRole;
  if('status' in input){if(person.status==='pending')throw new AccessDenied(409,'INVITATION_REQUIRED');newStatus=input.status;}
  if(person.kind==='client'&&(newRole==='admin'||('memberships' in input&&input.memberships.length)))throw bad('CLIENT_INTERNAL_ACCESS');
  if(person.globalRole==='admin'&&person.status==='active'&&(newRole!=='admin'||newStatus!=='active')){
   const admins=await tx.select().from(schema.profile).where(and(eq(schema.profile.globalRole,'admin'),eq(schema.profile.status,'active')));
   if(admins.length<=1)throw new AccessDenied(409,'LAST_ADMIN');
  }
  if('memberships' in input){const items=await assignments(tx,input.memberships);await tx.delete(schema.membership).where(eq(schema.membership.userId,id));if(items.length)await tx.insert(schema.membership).values(items.map(m=>({...m,userId:id})));}
  await tx.update(schema.profile).set({globalRole:newRole,status:newStatus,version:sql`${schema.profile.version}+1`,authorizationVersion:sql`${schema.profile.authorizationVersion}+1`}).where(eq(schema.profile.userId,id));
  if(newStatus==='inactive')await tx.delete(schema.session).where(eq(schema.session.userId,id));
  await audit(tx,actor,'user.'+operation,id,{globalRole:newRole,status:newStatus});return userDetail(tx,id);
 });
}
export async function revokeSessions(db:Database,actor:Actor,id:string){await db.transaction(async transaction=>{const tx=transaction as unknown as Database;await lockAccess(tx);await checkActor(tx,actor);await userDetail(tx,id);await tx.delete(schema.session).where(eq(schema.session.userId,id));await audit(tx,actor,'sessions.revoked',id);});}
export async function catalog(db:Database){return {globalPermissions:await db.select().from(schema.globalPermission),areas:await db.select().from(schema.area),roles:await db.select().from(schema.role),areaRoles:await db.select().from(schema.areaRole),permissions:await db.select().from(schema.permission),rolePermissions:await db.select().from(schema.rolePermission)};}
export async function changePermissions(db:Database,actor:Actor,id:string,version:number,permissionIds:string[]){
 return db.transaction(async transaction=>{const tx=transaction as unknown as Database;await lockAccess(tx);await checkActor(tx,actor);
  const [role]=await tx.select().from(schema.role).where(eq(schema.role.id,id));if(!role)throw new AccessDenied(404,'NOT_FOUND');if(role.version!==version)throw new AccessDenied(409,'VERSION_CONFLICT');
  if(permissionIds.length){const existing=await tx.select().from(schema.permission).where(inArray(schema.permission.id,permissionIds));if(existing.length!==permissionIds.length)throw bad();}
  await tx.delete(schema.rolePermission).where(eq(schema.rolePermission.roleId,id));if(permissionIds.length)await tx.insert(schema.rolePermission).values(permissionIds.map(permissionId=>({roleId:id,permissionId})));
  await tx.update(schema.role).set({version:version+1}).where(eq(schema.role.id,id));
  await tx.execute(sql`UPDATE user_profile SET authorization_version=authorization_version+1,version=version+1 WHERE user_id IN (SELECT user_id FROM membership WHERE role_id=${id})`);
  await tx.insert(schema.auditEvent).values({actorId:actor.id,action:'role.permissions',targetType:'role',targetId:id,outcome:'success',safeChanges:{permissionIds},requestId:actor.requestId});return {id,version:version+1};
 });
}


/** Caller owns the identity lock and transaction; no independent commit or HTTP call. */
export async function provisionPendingUser(db:Database,input:InviteInput,options:UserOptions){
  const memberships=await assignments(db,input.memberships);
  if((await db.select({id:schema.user.id}).from(schema.user).where(sql`lower(${schema.user.email})=${input.email}`)).length)throw new AccessDenied(409,'EMAIL_EXISTS');
  const {user}=await createAuth(db,options).api.createUser({body:{name:input.name,email:input.email,password:randomBytes(48).toString('hex')}});
  await db.insert(schema.profile).values({userId:user.id,kind:input.kind,globalRole:input.globalRole,status:'pending'});
  if(memberships.length)await db.insert(schema.membership).values(memberships.map(m=>({...m,userId:user.id})));
  const response=await issue(db,user.id,user.email,options);
 return response;
}
