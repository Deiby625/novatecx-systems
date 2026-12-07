import type {Database} from '../../../../packages/database/src/client';
import type {Auth} from './config';
import {loadAccessContext} from '../authorization/context';
import {AccessDenied} from '../authorization/policy';
import {assertMfa} from './mfa-policy';
export async function authenticated(db:Database,auth:Auth,headers:Headers,options:{admin?:boolean;recent?:boolean;allowPendingMfa?:boolean}={}){
 const session=await auth.api.getSession({headers});
 if(!session||Date.now()-session.session.createdAt.getTime()>86400000)throw new AccessDenied(401,'UNAUTHORIZED');
 const context=await loadAccessContext(db,session.user.id);
 if(options.admin&&context.globalRole!=='admin')throw new AccessDenied(403,'FORBIDDEN');
 if(!options.allowPendingMfa)await assertMfa(db,session.session.id,context.globalRole==='admin'||!!session.user.twoFactorEnabled,options.recent);
 return {session,context};
}
