import {projectScope} from '../projects/repository';
import {Hono} from 'hono';
import {z} from 'zod';
import {contactCreate,contactUpdate,contactList,companyCommand} from '@novatecx/contracts';
import type {Database} from '../../../../../packages/database/src/client';
import type {Auth} from '../../auth/config';
import {authenticated} from '../../auth/access';
import {AccessDenied,requireGlobalPermission} from '../../authorization/policy';
import type {Actor} from '../users/service';
import {contactDetail,listContacts} from './repository';
import {createContact,updateContact,archiveContact} from './service';
function parse<T>(schema:z.ZodType<T>,input:unknown){const result=schema.safeParse(input);if(!result.success)throw new AccessDenied(400,'INVALID_INPUT');return result.data;}
export function contactsRoutes(db:Database,auth:Auth){
 const app=new Hono<{Variables:{actor:Actor;scope:string|undefined}}>();
 for(const path of ['/api/v1/contacts','/api/v1/contacts/*'])app.use(path,async(c,next)=>{const {session,context}=await authenticated(db,auth,c.req.raw.headers);if(c.req.method==='GET'&&context.globalRole!=='admin'&&!context.globalPermissions?.includes('contacts.read')){const header=c.req.header('X-Area-Id');if(!header)throw new AccessDenied(403,'FORBIDDEN');c.set('scope',await projectScope(db,context,parse(z.uuid(),header)));}else requireGlobalPermission(context,'contacts.read');c.set('actor',{id:context.userId,sessionId:session.session.id,requestId:c.req.header('x-request-id')??crypto.randomUUID()});await next();});
 app.get('/api/v1/contacts',async c=>c.json(await listContacts(db,parse(contactList,c.req.query()),c.get('scope'))));
 app.post('/api/v1/contacts',async c=>c.json(await createContact(db,c.get('actor'),parse(contactCreate,await c.req.json()),c.req.header('idempotency-key')??''),201));
 app.get('/api/v1/contacts/:id',async c=>c.json(await contactDetail(db,parse(z.uuid(),c.req.param('id')),c.get('scope'))));
 app.patch('/api/v1/contacts/:id',async c=>c.json(await updateContact(db,c.get('actor'),parse(z.uuid(),c.req.param('id')),parse(contactUpdate,await c.req.json()))));
 for(const action of ['archive','restore'])app.post('/api/v1/contacts/:id/'+action,async c=>{const input=parse(companyCommand,await c.req.json());return c.json(await archiveContact(db,c.get('actor'),parse(z.uuid(),c.req.param('id')),input.version,action==='archive',c.req.header('idempotency-key')??''));});
 return app;
}
