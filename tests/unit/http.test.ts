import {it,expect} from 'vitest';
import {createApp} from '../../apps/api-ordenes/src/http/app';
import {isDependencyFailure} from '../../apps/api-ordenes/src/http/dependency-error';
import {AccessDenied} from '../../apps/api-ordenes/src/authorization/policy';
import {RateLimited} from '../../apps/api-ordenes/src/auth/rate-limit';
it('returns a sanitized JSON envelope and no-store for oversized API bodies',async()=>{
 const app=createApp({origin:'http://localhost',checkDatabase:async()=>{}});
 app.post('/api/v1/test',c=>c.json({unexpected:true}));
 const response=await app.request('/api/v1/test',{method:'POST',headers:{origin:'http://localhost','content-type':'application/json'},body:JSON.stringify({value:'x'.repeat(256*1024)})});
 expect(response.status).toBe(413);expect(response.headers.get('cache-control')).toBe('no-store');
 expect(await response.json()).toEqual({error:{code:'PAYLOAD_TOO_LARGE',message:expect.any(String),requestId:expect.any(String)}});
});
it('preserves status, request ID and safe error envelopes across HTTP failures',async()=>{
 const app=createApp({origin:'http://localhost',checkDatabase:async()=>{}});
 for(const status of [401,403,404,409] as const)app.get('/api/v1/error/'+status,()=>{throw new AccessDenied(status,'DENIED');});
 app.get('/api/v1/error/429',()=>{throw new RateLimited(37);});
 app.get('/api/v1/error/503',()=>{throw Object.assign(new Error('private SQL password'),{code:'08006'});});
 for(const status of [401,403,404,409,429,503]){
  const response=await app.request('/api/v1/error/'+status);expect(response.status).toBe(status);
  expect(response.headers.get('cache-control')).toBe('no-store');
  const body=await response.json();expect(body.error.requestId).toBe(response.headers.get('x-request-id'));
  expect(body.error.message).toEqual(expect.any(String));expect(JSON.stringify(body)).not.toContain('private SQL');
  if(status===429)expect(response.headers.get('retry-after')).toBe('37');
 }
});
it('denies cross-origin mutations before routes',async()=>{const app=createApp({origin:'https://internal.test',checkDatabase:async()=>{}});const response=await app.request('/api/v1/users',{method:'POST',headers:{origin:'https://evil.test'}});expect(response.status).toBe(403);});
it('readiness does not expose database errors',async()=>{const app=createApp({origin:'http://localhost',checkDatabase:async()=>{throw new Error('password-secret');}});const response=await app.request('/health/ready');expect(response.status).toBe(503);expect(await response.text()).not.toContain('password-secret');});
it('recognizes wrapped connection failures but does not label application bugs as dependency outages',()=>{
 for(const code of ['08006','53300','57P01','57014','ECONNREFUSED','ECONNRESET','ETIMEDOUT'])expect(isDependencyFailure(new Error('wrapper',{cause:Object.assign(new Error('private driver text'),{code})}))).toBe(true);
 expect(isDependencyFailure(new Error('timeout exceeded when trying to connect'))).toBe(true);
 expect(isDependencyFailure(new Error('Unexpected programming failure'))).toBe(false);
 expect(isDependencyFailure(Object.assign(new Error('constraint'),{code:'23505'}))).toBe(false);
 const circular:{cause?:unknown}={};circular.cause=circular;
 expect(isDependencyFailure(circular)).toBe(false);
});
