import {sql} from 'drizzle-orm';
import {pgTable,uuid,text,timestamp,integer,uniqueIndex,index,check} from 'drizzle-orm/pg-core';
import {profile} from './access';
import {session} from './auth';
export const invitation=pgTable('invitation',{
 id:uuid('id').primaryKey().defaultRandom(),userId:text('user_id').notNull().references(()=>profile.userId,{onDelete:'restrict'}),
 tokenHash:text('token_hash').notNull().unique(),expiresAt:timestamp('expires_at',{withTimezone:true}).notNull(),
 state:text('state').notNull().default('pending'),consumedAt:timestamp('consumed_at',{withTimezone:true}),
},t=>[check('invitation_state',sql`${t.state} in ('pending','consumed','revoked','expired')`),uniqueIndex('one_pending_invitation').on(t.userId).where(sql`${t.state}='pending'`)]);
export const mailOutbox=pgTable('mail_outbox',{
 invitationId:uuid('invitation_id').references(()=>invitation.id,{onDelete:'restrict'}),
 id:uuid('id').primaryKey().defaultRandom(),recipient:text('recipient').notNull(),kind:text('kind').notNull(),
 encryptedPayload:text('encrypted_payload'),state:text('state').notNull().default('pending'),
 attempts:integer('attempts').notNull().default(0),nextAttemptAt:timestamp('next_attempt_at',{withTimezone:true}).notNull().defaultNow(),
 leaseUntil:timestamp('lease_until',{withTimezone:true}),expiresAt:timestamp('expires_at',{withTimezone:true}).notNull(),
},t=>[check('outbox_state',sql`${t.state} in ('pending','processing','sent','failed')`),check('outbox_attempts',sql`${t.attempts} between 0 and 5`),index('outbox_due').on(t.state,t.nextAttemptAt)]);
export const sessionAssurance=pgTable('session_assurance',{
 sessionId:text('session_id').primaryKey().references(()=>session.id,{onDelete:'cascade'}),
 verifiedAt:timestamp('verified_at',{withTimezone:true}).notNull().defaultNow(),
});
