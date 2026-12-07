import {Hono} from 'hono';
import type {Database} from '../../../../../packages/database/src/client';
import type {Auth} from '../../auth/config';
import {z} from 'zod';
import {pagination,projectQuery,projectCreate,projectUpdate,projectTransition,projectAreasUpdate,projectAreaUpdate,projectContactUpdate,projectContactDelete} from '@novatecx/contracts';
import {authenticated} from '../../auth/access';
import {AccessDenied,type AccessContext} from '../../authorization/policy';
import type {Actor} from '../users/service';
import {projectScope,listProjects,getProjectSection,getProject,getProjectContacts} from './repository';
import {createProject,updateProject,transitionProject,changeProjectAreas,updateProjectArea,assignProjectContact} from './service';
function parse<T>(schema:z.ZodType<T>,input:unknown){const result=schema.safeParse(input);if(!result.success)throw new AccessDenied(400,'INVALID_INPUT');return result.data;}
const id=(value:string)=>parse(z.uuid(),value);
export function projectsRoutes(db:Database,auth:Auth){
 const app=new Hono<{Variables:{actor:Actor;context:AccessContext}}>();
 for(const path of ['/api/v1/projects','/api/v1/projects/*'])app.use(path,async(c,next)=>{const {session,context}=await authenticated(db,auth,c.req.raw.headers);if(context.kind!=='internal')throw new AccessDenied(403,'FORBIDDEN');c.set('context',context);c.set('actor',{id:context.userId,sessionId:session.session.id,requestId:c.req.header('x-request-id')??crypto.randomUUID()});await next();});
 app.get('/api/v1/projects',async c=>{const header=c.req.header('X-Area-Id');const scope=await projectScope(db,c.get('context'),header===undefined?undefined:id(header));return c.json(await listProjects(db,scope,parse(projectQuery,c.req.query())));});
 app.post('/api/v1/projects',async c=>c.json(await createProject(db,c.get('actor'),parse(projectCreate,await c.req.json()),c.req.header('idempotency-key')??''),201));
 app.get('/api/v1/projects/:id',async c=>{const header=c.req.header('X-Area-Id');const scope=await projectScope(db,c.get('context'),header===undefined?undefined:id(header));return c.json(await getProject(db,id(c.req.param('id')),scope));});
 app.patch('/api/v1/projects/:id',async c=>c.json(await updateProject(db,c.get('actor'),id(c.req.param('id')),parse(projectUpdate,await c.req.json()))));
 app.post('/api/v1/projects/:id/transition',async c=>c.json(await transitionProject(db,c.get('actor'),id(c.req.param('id')),parse(projectTransition,await c.req.json()),c.req.header('idempotency-key')??'')));
 app.put('/api/v1/projects/:id/areas',async c=>c.json(await changeProjectAreas(db,c.get('actor'),id(c.req.param('id')),parse(projectAreasUpdate,await c.req.json()),c.req.header('idempotency-key')??'')));
 app.get('/api/v1/projects/:id/areas/:areaId',async c=>{const areaId=id(c.req.param('areaId')),header=c.req.header('X-Area-Id');if(header===undefined)throw new AccessDenied(400,'AREA_REQUIRED');if(id(header)!==areaId)throw new AccessDenied(400,'AREA_MISMATCH');await projectScope(db,c.get('context'),areaId);return c.json(await getProjectSection(db,id(c.req.param('id')),areaId));});
 app.patch('/api/v1/projects/:id/areas/:areaId',async c=>{const areaId=id(c.req.param('areaId')),header=c.req.header('X-Area-Id');if(!header)throw new AccessDenied(400,'AREA_REQUIRED');if(id(header)!==areaId)throw new AccessDenied(400,'AREA_MISMATCH');await projectScope(db,c.get('context'),areaId);const context=c.get('context');const global=context.globalRole==='admin'||!!context.globalPermissions?.includes('projects.read_global')&&!!context.globalPermissions?.includes('projects.update_global');return c.json(await updateProjectArea(db,c.get('actor'),id(c.req.param('id')),areaId,parse(projectAreaUpdate,await c.req.json()),global));});
 app.get('/api/v1/projects/:id/contacts',async c=>{const header=c.req.header('X-Area-Id');const scope=await projectScope(db,c.get('context'),header===undefined?undefined:id(header));return c.json(await getProjectContacts(db,id(c.req.param('id')),scope,parse(pagination,c.req.query())));});
 for(const method of ['PUT','DELETE'])app.on(method,'/api/v1/projects/:id/contacts/:contactId',async c=>c.json(await assignProjectContact(db,c.get('actor'),id(c.req.param('id')),id(c.req.param('contactId')),method==='DELETE'?{...parse(projectContactDelete,await c.req.json()),projectAreaId:null}:parse(projectContactUpdate,await c.req.json()),c.req.header('idempotency-key')??'',method==='DELETE')));
 return app;
}
