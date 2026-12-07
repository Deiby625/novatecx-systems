import {Hono} from 'hono';
import {z} from 'zod';
import {contactClientInvitation,contactClientLinkInput,contactClientAssignment,pagination} from '@novatecx/contracts';
import type {Database} from '../../../../../packages/database/src/client';
import type {Auth} from '../../auth/config';
import {authenticated} from '../../auth/access';
import {AccessDenied,requireGlobalPermission} from '../../authorization/policy';
import type {Actor,UserOptions} from '../users/service';
import {clientAccess,inviteContactClient,linkContactClient,assignContactProject,contactClientProjects,clientCandidates} from './client-access';
function parse<T>(schema:z.ZodType<T>,input:unknown){const result=schema.safeParse(input);if(!result.success)throw new AccessDenied(400,'INVALID_INPUT');return result.data;}
export function contactClientRoutes(db:Database,auth:Auth,options:UserOptions){
 const app=new Hono();
 async function actor(headers:Headers,capability:string){const {context,session}=await authenticated(db,auth,headers);requireGlobalPermission(context,'contacts.read');requireGlobalPermission(context,capability);return {id:context.userId,sessionId:session.session.id,requestId:headers.get('x-request-id')??crypto.randomUUID()} satisfies Actor;}
 app.get('/api/v1/contacts/:id/client-access',async c=>{const {context}=await authenticated(db,auth,c.req.raw.headers);requireGlobalPermission(context,'contacts.read');if(context.globalRole!=='admin'&&!context.globalPermissions?.some(p=>['clients.invite','clients.link','clients.assign'].includes(p)))throw new AccessDenied(403,'FORBIDDEN');return c.json(await clientAccess(db,parse(z.uuid(),c.req.param('id'))));});
 app.post('/api/v1/contacts/:id/client-invitation',async c=>c.json(await inviteContactClient(db,await actor(c.req.raw.headers,'clients.invite'),parse(z.uuid(),c.req.param('id')),parse(contactClientInvitation,await c.req.json()),c.req.header('idempotency-key')??'',options),201));
 app.put('/api/v1/contacts/:id/client-link',async c=>c.json(await linkContactClient(db,await actor(c.req.raw.headers,'clients.link'),parse(z.uuid(),c.req.param('id')),parse(contactClientLinkInput,await c.req.json()),c.req.header('idempotency-key')??'')));
 app.get('/api/v1/contacts/:id/client-projects',async c=>{await actor(c.req.raw.headers,'clients.assign');const {context}=await authenticated(db,auth,c.req.raw.headers);requireGlobalPermission(context,'projects.read_global');return c.json(await contactClientProjects(db,parse(z.uuid(),c.req.param('id')),parse(pagination,c.req.query())));});
 app.put('/api/v1/contacts/:id/client-projects/:projectId',async c=>c.json(await assignContactProject(db,await actor(c.req.raw.headers,'clients.assign'),parse(z.uuid(),c.req.param('id')),parse(z.uuid(),c.req.param('projectId')),parse(contactClientAssignment,await c.req.json()),c.req.header('idempotency-key')??'')));
 app.get('/api/v1/access/client-candidates',async c=>{await authenticated(db,auth,c.req.raw.headers,{admin:true,recent:true});return c.json(await clientCandidates(db,parse(pagination,c.req.query())));});
 return app;
}
