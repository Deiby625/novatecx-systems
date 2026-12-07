import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { requestId } from 'hono/request-id';
import { AccessDenied } from '../authorization/policy';
import { logEvent } from '../observability/logger';
import { RateLimited } from '../auth/rate-limit';
import { trustedProxy } from './proxy';
import { isDependencyFailure } from './dependency-error';

export function createApp(options:{origin:string;checkDatabase:()=>Promise<void>;proxySecret?:string|undefined}){
 const app=new Hono();
 app.use('*',requestId());
 app.use('*',secureHeaders());
 app.use('/api/*',async(c,next)=>{c.header('Cache-Control','no-store');await next();c.header('Cache-Control','no-store');});
 app.use('*',bodyLimit({maxSize:256*1024,onError:c=>c.json({error:{code:'PAYLOAD_TOO_LARGE',message:'La solicitud supera el tamaño permitido',requestId:c.get('requestId')}},413)}));
 app.use('/api/*',async(c,next)=>{
  if(options.proxySecret&&!trustedProxy(c.req.raw.headers,options.proxySecret))
   return c.json({error:{code:'FORBIDDEN',message:'Proxy no autorizado',requestId:c.get('requestId')}},403);
  if(!['GET','HEAD','OPTIONS'].includes(c.req.method)&&c.req.header('origin')!==options.origin)
   return c.json({error:{code:'FORBIDDEN',message:'Origen no permitido',requestId:c.get('requestId')}},403);
  await next();
 });
 app.get('/health/live',c=>c.json({ok:true}));
 app.get('/health/ready',async c=>{
  try{await options.checkDatabase();return c.json({ok:true});}
  catch{return c.json({ok:false},503);}
 });
 app.onError((error,c)=>{
  if(error instanceof RateLimited){c.header('Retry-After',String(error.retryAfter));return c.json({error:{code:'RATE_LIMITED',message:'Espera antes de reintentar',requestId:c.get('requestId')}},429);}
  if(error instanceof SyntaxError)return c.json({error:{code:'INVALID_INPUT',message:'Entrada inválida',requestId:c.get('requestId')}},400);
  const status=error instanceof AccessDenied?error.status:isDependencyFailure(error)?503:500;
  logEvent({level:'error',event:'request_failed',requestId:c.get('requestId'),status});
  return c.json({error:{code:error instanceof AccessDenied?error.code:status===503?'SERVICE_UNAVAILABLE':'INTERNAL_ERROR',message:'No se pudo completar la solicitud',requestId:c.get('requestId')}},status);
 });
 app.notFound(c=>c.json({error:{code:'NOT_FOUND',message:'Recurso no encontrado',requestId:c.get('requestId')}},404));
 return app;
}
