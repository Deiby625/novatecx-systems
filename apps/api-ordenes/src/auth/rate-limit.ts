import {createHmac} from 'node:crypto';
import {sql} from 'drizzle-orm';
import type {Database} from '../../../../packages/database/src/client';
export class RateLimited extends Error{
 constructor(public readonly retryAfter:number){super('Too many attempts');}
}
export async function consumeLimit(db:Database,secret:string,key:string,limit:number,seconds:number){
 const hash=createHmac('sha256',secret).update(key).digest('hex');
 const start=new Date(Math.floor(Date.now()/(seconds*1000))*seconds*1000);
 const end=new Date(start.getTime()+seconds*1000);
 const result=await db.execute(sql`INSERT INTO security_counter(key_hash,window_start,count,expires_at) VALUES(${hash},${start},1,${end}) ON CONFLICT(key_hash,window_start) DO UPDATE SET count=security_counter.count+1 RETURNING count`);
 if(Number(result.rows[0]?.count)>limit)throw new RateLimited(Math.max(1,Math.ceil((end.getTime()-Date.now())/1000)));
}

/** Reserve capacity before password verification; retain only credential failures afterwards. */
export async function limitLoginFailures(db:Database,secret:string,ip:string,email:string,verify:()=>Promise<Response>){
 const seconds=900;
 const start=new Date(Math.floor(Date.now()/(seconds*1000))*seconds*1000);
 const end=new Date(start.getTime()+seconds*1000);
 const buckets=[{key:'login-failure:'+ip,limit:50},{key:'login-failure:'+ip+':'+email.trim().toLowerCase(),limit:5}]
  .map(bucket=>({...bucket,hash:createHmac('sha256',secret).update(bucket.key).digest('hex')}));
 // Both reservations commit together. No transaction/connection is held during hashing.
 await db.transaction(async tx=>{
  for(const bucket of buckets){
   const result=await tx.execute(sql`INSERT INTO security_counter(key_hash,window_start,count,expires_at)
    VALUES(${bucket.hash},${start},1,${end}) ON CONFLICT(key_hash,window_start)
    DO UPDATE SET count=security_counter.count+1 WHERE security_counter.count<${bucket.limit} RETURNING count`);
   if(result.rows.length===0)throw new RateLimited(Math.max(1,Math.ceil((end.getTime()-Date.now())/1000)));
  }
 });
 let retain=false;
 try{
  const response=await verify();
  retain=response.status>=400&&response.status<500&&response.status!==429;
  return response;
 }finally{
  if(!retain)await db.transaction(async tx=>{
   for(const bucket of buckets)await tx.execute(sql`UPDATE security_counter SET count=GREATEST(0,count-1) WHERE key_hash=${bucket.hash} AND window_start=${start}`);
  });
 }
}
