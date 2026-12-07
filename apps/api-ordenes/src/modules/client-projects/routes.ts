import {Hono} from 'hono';
import type {Database} from '../../../../../packages/database/src/client';
import type {Auth} from '../../auth/config';
import type {PrivateDocuments} from './download';
import {downloadDocument} from './download';
import {z} from 'zod';
import {clientPagination} from '@novatecx/contracts';
import {authenticated} from '../../auth/access';
import {AccessDenied} from '../../authorization/policy';
import {listClientProjects,getClientProgress,requireClient} from './repository';
function id(value:string){if(!z.uuid().safeParse(value).success)throw new AccessDenied(400,'INVALID_INPUT');return value;}
function page(query:Record<string,string>){const parsed=clientPagination.safeParse(query);if(!parsed.success)throw new AccessDenied(400,'INVALID_INPUT');return parsed.data;}
export function clientProjectsRoutes(db:Database,auth:Auth,documents?:PrivateDocuments){
 const app=new Hono();
 app.get('/api/v1/client/projects',async c=>{
  const {context}=await authenticated(db,auth,c.req.raw.headers);requireClient(context);
  return c.json(await listClientProjects(db,context,page(c.req.query())));
 });
 app.get('/api/v1/client/projects/:id/progress',async c=>{
  const {context}=await authenticated(db,auth,c.req.raw.headers);requireClient(context);
  return c.json(await getClientProgress(db,context,id(c.req.param('id')),page(c.req.query())));
 });
 app.get('/api/v1/client/documents/:id/content',async c=>{
  const {context}=await authenticated(db,auth,c.req.raw.headers);requireClient(context);
  return downloadDocument(db,context,id(c.req.param('id')),c.req.raw.signal,documents);
 });
 return app;
}
