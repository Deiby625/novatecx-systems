import {randomBytes} from 'node:crypto';
import {and,eq} from 'drizzle-orm';
import {schema,type Database} from '../../../../packages/database/src/client';
import {createAuth} from './config';
import {issue,lockAccess,type UserOptions} from '../modules/users/service';
import {AccessDenied} from '../authorization/policy';
export async function bootstrap(db:Database,input:{name:string;email:string},options:UserOptions){
 return db.transaction(async transaction=>{const tx=transaction as unknown as Database;await lockAccess(tx);
  if((await tx.select().from(schema.profile).where(and(eq(schema.profile.globalRole,'admin'),eq(schema.profile.status,'active')))).length)throw new AccessDenied(409,'ADMIN_ALREADY_EXISTS');
  const pending=await tx.select({id:schema.user.id,email:schema.user.email}).from(schema.user).innerJoin(schema.profile,eq(schema.profile.userId,schema.user.id)).where(and(eq(schema.profile.globalRole,'admin'),eq(schema.profile.status,'pending')));
  if(pending.length&&pending[0]!.email!==input.email)throw new AccessDenied(409,'BOOTSTRAP_PENDING_OTHER_EMAIL');
  let id=pending[0]?.id;
  if(!id){
   const {user}=await createAuth(tx,options).api.createUser({body:{...input,password:randomBytes(48).toString('hex')}});id=user.id;
   await tx.insert(schema.profile).values({userId:id,kind:'internal',globalRole:'admin',status:'pending'});
  }
  const response=await issue(tx,id,input.email,options);
  await tx.insert(schema.auditEvent).values({actorId:null,action:'admin.bootstrap',targetType:'user',targetId:id,outcome:'success',safeChanges:{delivery:'queued'},requestId:crypto.randomUUID()});return response;
 });
}
