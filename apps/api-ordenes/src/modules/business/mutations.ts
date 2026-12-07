import {createHash} from 'node:crypto';
import {and,eq} from 'drizzle-orm';
import {z} from 'zod';
import {schema,type Database} from '../../../../../packages/database/src/client';
import {lockAccess,type Actor} from '../users/service';
import {loadAccessContext} from '../../authorization/context';
import {AccessDenied,requireGlobalPermission,requirePermission} from '../../authorization/policy';
import {assertMfa} from '../../auth/mfa-policy';
export async function businessMutation<T>(db:Database,actor:Actor,capability:string|((tx:Database)=>Promise<string>),operation:string,body:unknown,key:string|undefined,run:(tx:Database)=>Promise<T>,additionalPermissions:string[]=[],areaId?:string):Promise<T>{
 if(key!==undefined&&!z.uuid().safeParse(key).success)throw new AccessDenied(400,'INVALID_INPUT');
 return db.transaction(async transaction=>{
  const tx=transaction as unknown as Database;await lockAccess(tx);
  const [session]=await tx.select().from(schema.session).where(and(eq(schema.session.id,actor.sessionId),eq(schema.session.userId,actor.id)));
  if(!session||session.expiresAt.getTime()<=Date.now()||Date.now()-session.createdAt.getTime()>86400000)throw new AccessDenied(401,'UNAUTHORIZED');
  const context=await loadAccessContext(tx,actor.id);
  // Dynamic capabilities are used for project transitions; their original requirement
  // is retained on idempotent replay, so a revoked grant cannot be bypassed by a retry.
  const module=typeof capability==='string'?capability.split('.')[0]:'projects';
  if(!areaId)requireGlobalPermission(context,module==='projects'?'projects.read_global':module==='clients'?'contacts.read':module+'.read');
  const hash=createHash('sha256').update(JSON.stringify({operation,body})).digest('hex');
  const [stored]=key?await tx.select().from(schema.idempotencyRequest).where(and(eq(schema.idempotencyRequest.actorId,actor.id),eq(schema.idempotencyRequest.key,key))):[];
  const prior=stored&&stored.expiresAt.getTime()>Date.now()?stored:undefined;
  const envelope=prior?.responseSafe as {requiredCapability?:string;value?:T}|undefined;
  const required=typeof capability==='string'?capability:prior&&envelope?.requiredCapability?envelope.requiredCapability:await capability(tx);
  if(areaId){requirePermission(context,'projects.read',areaId);requirePermission(context,required,areaId);}else requireGlobalPermission(context,required);
  for(const permission of additionalPermissions)requireGlobalPermission(context,permission);
  const [person]=await tx.select().from(schema.user).where(eq(schema.user.id,actor.id));
  await assertMfa(tx,actor.sessionId,module==='clients'||context.globalRole==='admin'||!!person?.twoFactorEnabled,module==='clients');
  if(prior){if(prior.requestHash!==hash)throw new AccessDenied(409,'IDEMPOTENCY_CONFLICT');return typeof capability==='string'?prior.responseSafe as T:envelope!.value as T;}
  if(stored)await tx.delete(schema.idempotencyRequest).where(and(eq(schema.idempotencyRequest.actorId,actor.id),eq(schema.idempotencyRequest.key,key!)));
  const result=await run(tx);
  if(key)await tx.insert(schema.idempotencyRequest).values({actorId:actor.id,key,requestHash:hash,state:'complete',responseSafe:typeof capability==='string'?result:{requiredCapability:required,value:result},expiresAt:new Date(Date.now()+86400000)});
  return result;
 });
}
