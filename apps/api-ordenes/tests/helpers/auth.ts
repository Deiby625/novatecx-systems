import { createHmac } from 'node:crypto';
import type { Hono } from 'hono';
export function totp(uri: string) {
 const secret=new URL(uri).searchParams.get('secret')!;
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
 const bits=[...secret.replace(/=+$/,'').toUpperCase()].map(c=>alphabet.indexOf(c).toString(2).padStart(5,'0')).join('');
 const bytes=Buffer.from(bits.match(/.{8}/g)!.map(b=>parseInt(b,2)));
 const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const hash=createHmac('sha1',bytes).update(counter).digest();const offset=hash[19]!&15;
 return ((hash.readUInt32BE(offset)&0x7fffffff)%1000000).toString().padStart(6,'0');
}
export function browser(app:Hono,origin='http://localhost:3000'){
 const cookies=new Map<string,string>();
 return {cookies,async request(path:string,body?:unknown,method=body===undefined?'GET':'POST',headers:Record<string,string>={}){
  const response=await app.request(origin+path,{method,headers:{origin,'content-type':'application/json',cookie:[...cookies].map(([k,v])=>k+'='+v).join('; '),...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})});
  for(const cookie of response.headers.getSetCookie()){const part=cookie.split(';')[0]!;const i=part.indexOf('=');cookies.set(part.slice(0,i),part.slice(i+1));}
  return response;
 }};
}
