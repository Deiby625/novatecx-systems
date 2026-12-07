import {createHash} from 'node:crypto';
import {eq,and,sql} from 'drizzle-orm';
import type {Database} from '../../../../packages/database/src/client';
import {profile,authSchema,auditEvent} from '@novatecx/database';
import {invitation} from '../../../../packages/database/src/schema/invitations';
import {createAuth} from './config';
export class InvalidInvitation extends Error {
 constructor(){super('Invalid invitation');}
}
export async function acceptInvitation(db:Database,token:string,password:string,options:Parameters<typeof createAuth>[1]){
 if(!/^[a-f0-9]{64}$/.test(token)||password.length<12||password.length>128)throw new InvalidInvitation();
 const hash=createHash('sha256').update(token).digest('hex');
 return db.transaction(async tx=>{
  await tx.execute(sql`SELECT pg_advisory_xact_lock(736202)`);
  const [record]=await tx.select().from(invitation).where(and(eq(invitation.tokenHash,hash),eq(invitation.state,'pending'))).for('update');
  if(!record||record.expiresAt.getTime()<=Date.now())throw new InvalidInvitation();
  const [person]=await tx.select().from(profile).where(eq(profile.userId,record.userId));
  if(!person||person.status!=='pending')throw new InvalidInvitation();
  const [user]=await tx.select().from(authSchema.user).where(eq(authSchema.user.id,record.userId));
  if(!user)throw new InvalidInvitation();
  if(person.kind==='client'){const inactive=await tx.execute(sql`SELECT 1 FROM contact_client_link l JOIN company_contact c ON c.id=l.contact_id JOIN company co ON co.id=l.company_id WHERE l.client_user_id=${person.userId} AND (c.archived_at IS NOT NULL OR co.archived_at IS NOT NULL)`);if(inactive.rows.length)throw new InvalidInvitation();}
  let resetToken='';
  const auth=createAuth(tx as unknown as Database,options,value=>{resetToken=value;});
  await auth.api.requestPasswordReset({body:{email:user.email}});
  if(!resetToken)throw new Error('Invitation could not be completed');
  await auth.api.resetPassword({body:{token:resetToken,newPassword:password}});
  await tx.update(authSchema.user).set({emailVerified:true}).where(eq(authSchema.user.id,record.userId));
  await tx.update(profile).set({status:'active'}).where(eq(profile.userId,record.userId));
  await tx.update(invitation).set({state:'consumed',consumedAt:new Date()}).where(eq(invitation.id,record.id));
  await tx.insert(auditEvent).values({actorId:record.userId,action:'invitation.accepted',targetType:'user',targetId:record.userId,outcome:'success',safeChanges:{status:'active'},requestId:crypto.randomUUID()});
  return {status:'active',next:'sign-in'} as const;
 });
}
