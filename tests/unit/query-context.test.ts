import {it,expect} from 'vitest';
import {accessKey,retryRead} from '../../apps/novatecx-dashboard/src/lib/query-context';
it('never reuses keys across account, authorization version or area',()=>{
 const scope={user:{id:'a'},authorizationVersion:1};
 const key=accessKey(scope,'projects','redes');
 expect(accessKey({...scope,user:{id:'b'}},'projects','redes')).not.toEqual(key);
 expect(accessKey({...scope,authorizationVersion:2},'projects','redes')).not.toEqual(key);
 expect(accessKey(scope,'projects','electrica')).not.toEqual(key);
});
it('retries transient reads twice but never authentication, authorization or other client errors',()=>{
 for(const status of [400,401,403,404,409,429]){expect(retryRead(0,{status})).toBe(false);expect(retryRead(0,{response:{status}})).toBe(false);}
 expect(retryRead(0,new Error('network'))).toBe(true);expect(retryRead(1,{response:{status:503}})).toBe(true);expect(retryRead(2,{response:{status:503}})).toBe(false);
});
