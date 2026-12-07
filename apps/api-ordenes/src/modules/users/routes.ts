import {Hono} from 'hono';
import {sql} from 'drizzle-orm';
import {z} from 'zod';
import {userList,invitationInput,accessUpdate,statusUpdate,pagination,globalGrantsUpdate} from '@novatecx/contracts';
import type {Database} from '../../../../../packages/database/src/client';
import type {Auth} from '../../auth/config';
import {authenticated} from '../../auth/access';
import {consumeLimit} from '../../auth/rate-limit';
import {bad,catalog,listUsers,userDetail,inviteUser,resend,updateUser,revokeSessions,changePermissions,type Actor,type UserOptions} from './service';
import {globalGrants,changeGlobalGrants} from './global-permissions';
const permissionsInput=z.strictObject({version:z.number().int().positive(),permissionIds:z.array(z.uuid()).max(200).refine(ids=>new Set(ids).size===ids.length)});
export function usersRoutes(db:Database,auth:Auth,options:UserOptions&{securitySecret:string}){
 const app=new Hono<{Variables:{actor:Actor}}>();
 for(const path of ['/api/v1/users','/api/v1/users/*','/api/v1/invitations','/api/v1/invitations/:id/resend','/api/v1/access/*','/api/v1/audit-events'])app.use(path,async(c,next)=>{
  const {session,context}=await authenticated(db,auth,c.req.raw.headers,{admin:true,recent:c.req.method!=='GET'});
  c.set('actor',{id:context.userId,sessionId:session.session.id,requestId:c.req.header('x-request-id')??crypto.randomUUID()});await next();
 });
 app.get('/api/v1/users',async c=>{const query=userList.safeParse(c.req.query());if(!query.success)throw bad();return c.json(await listUsers(db,query.data));});
 app.get('/api/v1/users/:id',async c=>c.json(await userDetail(db,c.req.param('id'))));
 app.post('/api/v1/invitations',async c=>{
  const input=invitationInput.safeParse(await c.req.json());if(!input.success)throw bad();
  await consumeLimit(db,options.securitySecret,'invitation-admin:'+c.get('actor').id,20,3600);
  return c.json(await inviteUser(db,c.get('actor'),input.data,c.req.header('idempotency-key')??'',options),201);
 });
 app.post('/api/v1/invitations/:id/resend',async c=>{
  if(!z.uuid().safeParse(c.req.param('id')).success)throw bad();
  await consumeLimit(db,options.securitySecret,'invitation-admin:'+c.get('actor').id,20,3600);
  return c.json(await resend(db,c.get('actor'),c.req.param('id'),c.req.header('idempotency-key')??'',options),202);
 });
 app.patch('/api/v1/users/:id/access',async c=>{const input=accessUpdate.safeParse(await c.req.json());if(!input.success)throw bad();return c.json(await updateUser(db,c.get('actor'),c.req.param('id'),'access',input.data));});
 app.patch('/api/v1/users/:id/status',async c=>{const input=statusUpdate.safeParse(await c.req.json());if(!input.success)throw bad();return c.json(await updateUser(db,c.get('actor'),c.req.param('id'),'status',input.data));});
 app.post('/api/v1/users/:id/revoke-sessions',async c=>{await revokeSessions(db,c.get('actor'),c.req.param('id'));return c.body(null,204);});
 app.get('/api/v1/access/catalog',async c=>c.json(await catalog(db)));
 app.get('/api/v1/access/users/:id/global-permissions',async c=>c.json(await globalGrants(db,c.req.param('id'))));
 app.put('/api/v1/access/users/:id/global-permissions',async c=>{const input=globalGrantsUpdate.safeParse(await c.req.json());if(!input.success)throw bad();return c.json(await changeGlobalGrants(db,c.get('actor'),c.req.param('id'),input.data.version,input.data.permissionIds));});
 app.put('/api/v1/access/roles/:id/permissions',async c=>{const input=permissionsInput.safeParse(await c.req.json());if(!input.success||!z.uuid().safeParse(c.req.param('id')).success)throw bad();return c.json(await changePermissions(db,c.get('actor'),c.req.param('id'),input.data.version,input.data.permissionIds));});
 app.get('/api/v1/audit-events',async c=>{
  const input=pagination.extend({targetType:z.string().max(50).optional(),targetId:z.string().max(100).optional()}).safeParse(c.req.query());if(!input.success)throw bad();
  const q=input.data;const where=sql`true ${q.targetType?sql`AND target_type=${q.targetType}`:sql``} ${q.targetId?sql`AND target_id=${q.targetId}`:sql``}`;
  return c.json(await db.transaction(async tx=>{
   const count=await tx.execute(sql`SELECT count(*)::int AS total FROM audit_event WHERE ${where}`);const total=Number(count.rows[0]!.total),totalPages=Math.ceil(total/q.pageSize),page=Math.min(q.page,Math.max(1,totalPages));
   const events=await tx.execute(sql`SELECT id,actor_id AS "actorId",action,target_type AS "targetType",target_id AS "targetId",outcome,safe_changes AS "safeChanges",occurred_at AS "occurredAt" FROM audit_event WHERE ${where} ORDER BY occurred_at DESC,id DESC LIMIT ${q.pageSize} OFFSET ${(page-1)*q.pageSize}`);
   return {items:events.rows,total,totalPages,page,pageSize:q.pageSize};
  },{isolationLevel:'repeatable read',accessMode:'read only'}));
 });
 return app;
}

