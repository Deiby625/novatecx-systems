import {eq,inArray,sql} from 'drizzle-orm';
import {schema,type Database} from '../../../../../packages/database/src/client';
import {lockAccess,checkActor,type Actor} from './service';
import {AccessDenied} from '../../authorization/policy';
export async function globalGrants(db:Database,id:string){
 const [person]=await db.select().from(schema.profile).where(eq(schema.profile.userId,id));if(!person)throw new AccessDenied(404,'NOT_FOUND');if(person.kind!=='internal')throw new AccessDenied(409,'INVALID_STATE');
 const grants=await db.select().from(schema.userGlobalPermission).where(eq(schema.userGlobalPermission.userId,id));
 return {version:person.version,permissionIds:grants.map(g=>g.permissionId),catalog:await db.select().from(schema.globalPermission)};
}
export async function changeGlobalGrants(db:Database,actor:Actor,id:string,version:number,permissionIds:string[]){
 return db.transaction(async transaction=>{const tx=transaction as unknown as Database;await lockAccess(tx);await checkActor(tx,actor);const current=await globalGrants(tx,id);if(current.version!==version)throw new AccessDenied(409,'VERSION_CONFLICT');
  if(permissionIds.length){const rows=await tx.select().from(schema.globalPermission).where(inArray(schema.globalPermission.id,permissionIds));if(rows.length!==permissionIds.length)throw new AccessDenied(400,'INVALID_INPUT');}
  await tx.delete(schema.userGlobalPermission).where(eq(schema.userGlobalPermission.userId,id));if(permissionIds.length)await tx.insert(schema.userGlobalPermission).values(permissionIds.map(permissionId=>({userId:id,permissionId})));
  await tx.update(schema.profile).set({version:version+1,authorizationVersion:sql`${schema.profile.authorizationVersion}+1`}).where(eq(schema.profile.userId,id));
  await tx.insert(schema.auditEvent).values({actorId:actor.id,action:'user.global-permissions',targetType:'user',targetId:id,outcome:'success',safeChanges:{permissionIds},requestId:actor.requestId});return globalGrants(tx,id);
 });
}
