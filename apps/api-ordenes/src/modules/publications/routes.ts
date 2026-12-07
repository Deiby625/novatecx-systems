import {Hono} from 'hono';
import {z} from 'zod';
import type {Database} from '../../../../../packages/database/src/client';
import type {Auth} from '../../auth/config';
import {authenticated} from '../../auth/access';
import {AccessDenied} from '../../authorization/policy';
import type {Actor} from '../users/service';
import {publicationCreate,publicationUpdate,publicationTransition,publicationQuery} from '@novatecx/contracts';
import {createPublication,updatePublication,transitionPublication} from './service';
import {getPublication,listPublications} from './repository';
import type {PrivateDocumentStorage} from './storage';
import {eq} from 'drizzle-orm';
import {clientPublication,publicationDocument} from '../../../../../packages/database/src/schema/publications';
function parse<T>(s:z.ZodType<T>,v:unknown){const r=s.safeParse(v);if(!r.success)throw new AccessDenied(400,'INVALID_INPUT');return r.data;}
export function publicationsRoutes(db:Database,auth:Auth,storage?:PrivateDocumentStorage){
 const app=new Hono<{Variables:{actor:Actor}}>();
 app.use('/api/v1/publications*',async(c,next)=>{const {session,context}=await authenticated(db,auth,c.req.raw.headers);if(context.kind!=='internal'||(context.globalRole!=='admin'&&!context.globalPermissions?.includes('projects.update_global')))throw new AccessDenied(403,'FORBIDDEN');c.set('actor',{id:context.userId,sessionId:session.session.id,requestId:c.req.header('x-request-id')??crypto.randomUUID()});await next();});
 app.get('/api/v1/publications',async c=>{const input=parse(publicationQuery,c.req.query());return c.json(await listPublications(db,{page:input.page,pageSize:input.pageSize,projectId:input.projectId,state:input.state}));});
 app.get('/api/v1/publications/:id',async c=>c.json(await getPublication(db,parse(z.uuid(),c.req.param('id')))));
 app.post('/api/v1/publications',async c=>c.json(await createPublication(db,c.get('actor'),parse(publicationCreate,await c.req.json()),c.req.header('idempotency-key')??''),201));
 app.patch('/api/v1/publications/:id',async c=>c.json(await updatePublication(db,c.get('actor'),parse(z.uuid(),c.req.param('id')),parse(publicationUpdate,await c.req.json()),c.req.header('idempotency-key')??'')));
 app.post('/api/v1/publications/:id/transition',async c=>c.json(await transitionPublication(db,c.get('actor'),parse(z.uuid(),c.req.param('id')),parse(publicationTransition,await c.req.json()),c.req.header('idempotency-key')??'')));
 app.post('/api/v1/publications/:id/documents',async c=>{
  if(!storage)throw new AccessDenied(503,'DOCUMENT_STORAGE_UNAVAILABLE');
  const id=parse(z.uuid(),c.req.param('id')),form=await c.req.formData(),file=form.get('file');
  if(!(file instanceof File)||file.size<1||file.size>20*1024*1024)throw new AccessDenied(400,'INVALID_DOCUMENT');
  const [publication]=await db.select().from(clientPublication).where(eq(clientPublication.id,id));
  if(!publication)throw new AccessDenied(404,'NOT_FOUND');
  const safe=file.name.normalize('NFKC').replace(/[\p{Cc}\p{Cf}<>:"/\\|?*]/gu,'_').replace(/\.{2,}/g,'_').slice(0,120)||'documento';
  const stored=await storage.put(id,safe,new Uint8Array(await file.arrayBuffer()),file.type||'application/octet-stream');
  const [row]=await db.insert(publicationDocument).values({publicationId:id,privateObjectKey:stored.key,displayName:stored.displayName}).returning();
  return c.json({id:row!.id,displayName:row!.displayName},201);
 });
 return app;
}
