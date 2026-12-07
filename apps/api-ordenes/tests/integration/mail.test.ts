import { randomBytes, randomUUID } from 'node:crypto';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { schema, type Database } from '../../../../packages/database/src/client';
import { assertTestDatabase } from '../../../../tests/helpers/database';
import { processMail, queueMail } from '../../src/mail/worker';

let root: pg.Pool;
let pool: pg.Pool;
let db: Database;
let namespace: string;
const key = randomBytes(32).toString('hex');
beforeEach(async () => {
  const connectionString = assertTestDatabase(process.env);
  namespace = 'mail_' + randomUUID().replaceAll('-', '');
  root = new pg.Pool({ connectionString, max: 1 });
  await root.query('CREATE SCHEMA "' + namespace + '"');
  pool = new pg.Pool({ connectionString, max: 4, options: '-c search_path=' + namespace });
  db = drizzle(pool, { schema });
  for (const migration of readMigrationFiles({ migrationsFolder: 'packages/database/migrations' })) {
    for (const statement of migration.sql) await pool.query(statement.replaceAll('"public".', '"' + namespace + '".'));
  }
});
afterEach(async () => {
  await pool?.end();
  if (root) {
    if (/^mail_[a-f0-9]{32}$/.test(namespace)) await root.query('DROP SCHEMA "' + namespace + '" CASCADE');
    await root.end();
  }
});
it('purges expired sensitive payload even when no message can be claimed', async () => {
  await queueMail(db, key, 'test@example.test', 'Invite', 'Secret invitation', new Date(Date.now() - 1000));
  const send = vi.fn();
  await processMail(db, key, 'sender@example.test', send);
  const [row] = await db.select().from(schema.mailOutbox);
  expect(row?.state).toBe('failed');
  expect(row?.encryptedPayload).toBeNull();
  expect(send).not.toHaveBeenCalled();
});
it('claims once with concurrent workers and clears ciphertext after delivery', async () => {
  await queueMail(db, key, 'test@example.test', 'Invite', 'Secret invitation', new Date(Date.now() + 60000));
  const send = vi.fn(async () => undefined);
  await Promise.all([processMail(db, key, 'sender@example.test', send), processMail(db, key, 'sender@example.test', send)]);
  expect(send).toHaveBeenCalledTimes(1);
  const [row] = await db.select().from(schema.mailOutbox);
  expect(row).toMatchObject({ state: 'sent', attempts: 1, encryptedPayload: null });
});
it('retries SMTP failures with backoff and terminates an abandoned fifth attempt', async () => {
  await queueMail(db, key, 'test@example.test', 'Invite', 'Secret invitation', new Date(Date.now() + 60000));
  await processMail(db, key, 'sender@example.test', async () => { throw new Error('SMTP unavailable'); });
  const [retry] = await db.select().from(schema.mailOutbox);
  expect(retry).toMatchObject({ state: 'pending', attempts: 1 });
  expect(retry!.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());
  await pool.query("UPDATE mail_outbox SET state='processing',attempts=5,lease_until=now()-interval '1 second'");
  await processMail(db, key, 'sender@example.test', vi.fn());
  const [failed] = await db.select().from(schema.mailOutbox);
  expect(failed).toMatchObject({ state: 'failed', encryptedPayload: null, leaseUntil: null });
});
it('reclaims an expired lease and prevents a late worker from overwriting the new delivery',async()=>{
 await queueMail(db,key,'lease@example.test','Invite','Synthetic link',new Date(Date.now()+60000));
 let started!:()=>void,release!:()=>void;
 const arrived=new Promise<void>(resolve=>{started=resolve;}),gate=new Promise<void>(resolve=>{release=resolve;});
 const first=processMail(db,key,'sender@example.test',async()=>{started();await gate;throw new Error('late SMTP failure');});
 await arrived;
 try{
  const premature=vi.fn();await processMail(db,key,'sender@example.test',premature);expect(premature).not.toHaveBeenCalled();
  await pool.query("UPDATE mail_outbox SET lease_until=now()-interval '1 second'");
  const replacement=vi.fn(async()=>undefined);await processMail(db,key,'sender@example.test',replacement);
  expect(replacement).toHaveBeenCalledTimes(1);
 }finally{release();await first;}
 const [row]=await db.select().from(schema.mailOutbox);
 expect(row).toMatchObject({state:'sent',attempts:2,encryptedPayload:null,leaseUntil:null});
});
