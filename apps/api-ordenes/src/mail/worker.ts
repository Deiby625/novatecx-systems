import {sql,and,eq} from 'drizzle-orm';
import {z} from 'zod';
import type {Database} from '../../../../packages/database/src/client';
import {mailOutbox} from '../../../../packages/database/src/schema/invitations';
import {encryptMessage,decryptMessage} from './crypto';
const payloadSchema=z.object({subject:z.string(),text:z.string()});
export async function queueMail(db:Database,key:string,email:string,subject:string,text:string,expiresAt:Date,invitationId?:string){
 await db.insert(mailOutbox).values({recipient:email,kind:'account',encryptedPayload:encryptMessage({subject,text},key),expiresAt,invitationId:invitationId??null});
}
export async function processMail(db:Database,key:string,from:string,send:(mail:{from:string;to:string;subject:string;text:string})=>Promise<unknown>){
 await db.execute(sql`UPDATE mail_outbox SET encrypted_payload=NULL,state='failed',lease_until=NULL WHERE state<>'sent' AND (expires_at<=now() OR (attempts>=5 AND (state<>'processing' OR lease_until<now())))`);
 await db.execute(sql`DELETE FROM security_counter WHERE expires_at<now()-interval '1 day'`);
 const claimed=await db.execute(sql`UPDATE mail_outbox SET state='processing',attempts=attempts+1,lease_until=now()+interval '60 seconds' WHERE id=(SELECT id FROM mail_outbox WHERE ((state='pending' AND next_attempt_at<=now()) OR (state='processing' AND lease_until<now())) AND attempts<5 AND expires_at>now() ORDER BY next_attempt_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`);
 const row=claimed.rows[0];
 if(!row)return;
 const id=String(row.id),attempt=Number(row.attempts);
 // A resumed worker must never overwrite a later claim or expiry cleanup.
 const owned=and(eq(mailOutbox.id,id),eq(mailOutbox.state,'processing'),eq(mailOutbox.attempts,attempt));
 try{
  if(row.invitation_id){const valid=await db.execute(sql`SELECT 1 FROM invitation i JOIN user_profile p ON p.user_id=i.user_id WHERE i.id=${String(row.invitation_id)} AND i.state='pending' AND i.expires_at>now() AND p.status='pending' AND NOT EXISTS(SELECT 1 FROM contact_client_link l JOIN company_contact cc ON cc.id=l.contact_id JOIN company c ON c.id=l.company_id WHERE l.client_user_id=p.user_id AND (cc.archived_at IS NOT NULL OR c.archived_at IS NOT NULL))`);if(!valid.rows.length){await db.update(mailOutbox).set({state:'failed',encryptedPayload:null,leaseUntil:null}).where(owned);return;}}
  const payload=payloadSchema.parse(decryptMessage(String(row.encrypted_payload),key));
  await send({from,to:String(row.recipient),...payload});
  await db.update(mailOutbox).set({state:'sent',encryptedPayload:null,leaseUntil:null}).where(owned);
 }catch{
  await db.update(mailOutbox).set({state:attempt>=5?'failed':'pending',...(attempt>=5?{encryptedPayload:null}:{}),leaseUntil:null,nextAttemptAt:new Date(Date.now()+Math.min(3600000,1000*2**attempt))}).where(owned);
 }
}
