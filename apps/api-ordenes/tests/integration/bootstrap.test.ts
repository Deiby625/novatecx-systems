import {randomBytes} from 'node:crypto';
import {beforeEach,afterEach,it,expect} from 'vitest';
import {eq} from 'drizzle-orm';
import {isolatedDatabase} from '../helpers/isolated-database';
import {bootstrap} from '../../src/auth/bootstrap-service';
import {schema} from '../../../../packages/database/src/client';
let fixture:Awaited<ReturnType<typeof isolatedDatabase>>;
const options={origin:'http://localhost:3000',secret:randomBytes(32).toString('hex'),encryptionKey:randomBytes(32).toString('hex'),sendReset:async()=>{}};
beforeEach(async()=>{fixture=await isolatedDatabase();});afterEach(async()=>{await fixture?.close();});
it('serializes bootstrap, resumes pending account and refuses once an administrator is active',async()=>{
 const input={name:'First admin',email:'first@example.test'};
 const results=await Promise.all([bootstrap(fixture.db,input,options),bootstrap(fixture.db,input,options)]);
 expect(results[0]!.userId).toBe(results[1]!.userId);
 expect(await fixture.db.select().from(schema.user)).toHaveLength(1);
 const invitations=await fixture.db.select().from(schema.invitation);expect(invitations.filter(i=>i.state==='pending')).toHaveLength(1);
 expect(invitations.filter(i=>i.state==='revoked')).toHaveLength(1);
 await fixture.db.update(schema.profile).set({status:'active'}).where(eq(schema.profile.userId,results[0]!.userId));
 await expect(bootstrap(fixture.db,input,options)).rejects.toMatchObject({code:'ADMIN_ALREADY_EXISTS'});
});
