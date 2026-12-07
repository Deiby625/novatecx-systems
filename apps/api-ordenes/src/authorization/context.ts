import { and,eq } from 'drizzle-orm';
import { profile,membership,area,rolePermission,permission,globalPermission,userGlobalPermission } from '@novatecx/database';
import type { Database } from '../../../../packages/database/src/client';
import { AccessDenied,type AccessContext } from './policy';
// userId MUST come from a server-verified Better Auth session, never request input.
export async function loadAccessContext(db:Database,userId:string):Promise<AccessContext>{
 const [person]=await db.select().from(profile).where(eq(profile.userId,userId));
 if(!person||person.status!=='active')throw new AccessDenied(401,'UNAUTHORIZED');
 const memberships=await db.select({areaId:membership.areaId,roleId:membership.roleId})
  .from(membership).innerJoin(area,eq(area.id,membership.areaId))
  .where(and(eq(membership.userId,userId),eq(membership.active,true),eq(area.active,true)));
 const resolved=[];
 for(const item of memberships){
  const grants=await db.select({module:permission.module,action:permission.action})
   .from(rolePermission).innerJoin(permission,eq(permission.id,rolePermission.permissionId))
   .where(eq(rolePermission.roleId,item.roleId));
  resolved.push({...item,permissions:grants.map(grant=>grant.module+'.'+grant.action)});
 }
 const globalGrants=person.kind==='internal'?await db.select({capability:globalPermission.capability}).from(userGlobalPermission).innerJoin(globalPermission,eq(globalPermission.id,userGlobalPermission.permissionId)).where(eq(userGlobalPermission.userId,userId)):[];
 return {userId,kind:person.kind as AccessContext['kind'],globalRole:person.globalRole as AccessContext['globalRole'],authorizationVersion:person.authorizationVersion,memberships:resolved,globalPermissions:globalGrants.map(g=>g.capability)};
}
