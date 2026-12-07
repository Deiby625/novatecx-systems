import { sql } from 'drizzle-orm';
import { pgTable, text, uuid, integer, timestamp, jsonb, primaryKey, check, index } from 'drizzle-orm/pg-core';
export const auditEvent = pgTable('audit_event', {
 id: uuid('id').primaryKey().defaultRandom(), actorId: text('actor_id'),
 action: text('action').notNull(), targetType: text('target_type').notNull(), targetId: text('target_id'),
 outcome: text('outcome').notNull(), safeChanges: jsonb('safe_changes'), requestId: text('request_id').notNull(),
 occurredAt: timestamp('occurred_at',{withTimezone:true}).notNull().defaultNow(),
}, t=>[index('audit_target_date').on(t.targetType,t.targetId,t.occurredAt)]);
export const securityCounter = pgTable('security_counter', {
 keyHash:text('key_hash').notNull(), windowStart:timestamp('window_start',{withTimezone:true}).notNull(),
 count:integer('count').notNull().default(0), expiresAt:timestamp('expires_at',{withTimezone:true}).notNull(),
},t=>[primaryKey({columns:[t.keyHash,t.windowStart]}),check('counter_nonnegative',sql`${t.count} >= 0`),index('counter_expiry').on(t.expiresAt)]);
export const bootstrapGuard = pgTable('bootstrap_guard', { id:integer('id').primaryKey().default(1) },t=>[check('bootstrap_singleton',sql`${t.id}=1`)]);
export const idempotencyRequest = pgTable('idempotency_request', {
 actorId:text('actor_id').notNull(), key:text('key').notNull(), requestHash:text('request_hash').notNull(),
 state:text('state').notNull(), leaseUntil:timestamp('lease_until',{withTimezone:true}),
 responseSafe:jsonb('response_safe'), expiresAt:timestamp('expires_at',{withTimezone:true}).notNull(),
},t=>[primaryKey({columns:[t.actorId,t.key]}),check('idempotency_state',sql`${t.state} in ('processing','complete')`),index('idempotency_expiry').on(t.expiresAt)]);
