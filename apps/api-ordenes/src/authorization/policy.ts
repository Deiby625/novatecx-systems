export type AccessContext = {
 userId:string;kind:'internal'|'client';globalRole:'admin'|'none';authorizationVersion:number;
 memberships:{areaId:string;roleId:string;permissions:string[]}[];globalPermissions?:string[];
};
export class AccessDenied extends Error { constructor(public readonly status:400|401|403|404|409|429|503, public readonly code:string){super(code);} }
export function requireGlobalPermission(context:AccessContext,capability:string){
 if(context.kind!=='internal')throw new AccessDenied(403,'FORBIDDEN');
 if(context.globalRole!=='admin'&&!context.globalPermissions?.includes(capability))throw new AccessDenied(403,'FORBIDDEN');
}
export function requirePermission(context:AccessContext, capability:string, areaId?:string) {
 if(context.globalRole==='admin')return;
 if(context.kind!=='internal'||!areaId)throw new AccessDenied(403,'FORBIDDEN');
 const membership=context.memberships.find(item=>item.areaId===areaId);
 if(!membership?.permissions.includes(capability))throw new AccessDenied(403,'FORBIDDEN');
}
export function requireArea(context:AccessContext, areaId:string) {
 if(context.globalRole==='admin')return;
 if(!context.memberships.some(item=>item.areaId===areaId))throw new AccessDenied(404,'NOT_FOUND');
}
