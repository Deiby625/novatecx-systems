import {and,eq,sql,inArray} from 'drizzle-orm';
import {z} from 'zod';
import {schema,type Database} from '../../../../../packages/database/src/client';
import {contactClientInvitation,contactClientLinkInput,contactClientAssignment} from '@novatecx/contracts';
import {AccessDenied} from '../../authorization/policy';
import {businessMutation} from '../business/mutations';
import {provisionPendingUser,issue,type Actor,type UserOptions} from '../users/service';
import {loadAccessContext} from '../../authorization/context';
const {company,companyContact,contactClientLink,clientProject,project,user,profile,invitation,mailOutbox,auditEvent}=schema;
async function translate<T>(run:()=>Promise<T>){try{return await run();}catch(e){const error=e as {code?:string;cause?:{code?:string}};const code=error.cause?.code??error.code;if(code==='EMAIL_EXISTS')throw new AccessDenied(409,'ACCOUNT_LINK_REQUIRED');if(code==='23505')throw new AccessDenied(409,'ALREADY_LINKED');if(code==='23514'||code==='23503')throw new AccessDenied(409,'INVALID_RELATION');throw e;}}
async function locked(db:Database,id:string,version:number){
 const [row]=await db.select().from(companyContact).where(eq(companyContact.id,id));if(!row)throw new AccessDenied(404,'NOT_FOUND');
 const [parent]=await db.select().from(company).where(eq(company.id,row.companyId)).for('update');const [current]=await db.select().from(companyContact).where(eq(companyContact.id,id)).for('update');
 if(!parent||parent.archivedAt||current!.archivedAt)throw new AccessDenied(409,'INVALID_STATE');if(current!.version!==version)throw new AccessDenied(409,'VERSION_CONFLICT');return current!;
}
async function changed(db:Database,actor:Actor,id:string,action:string){await db.update(companyContact).set({version:sql`${companyContact.version}+1`,updatedAt:new Date()}).where(eq(companyContact.id,id));await db.insert(auditEvent).values({actorId:actor.id,action:'contact.client.'+action,targetType:'contact',targetId:id,outcome:'success',safeChanges:{action},requestId:actor.requestId});}
async function validProjects(db:Database,companyId:string,ids:string[]){const rows=await db.select().from(project).where(and(inArray(project.id,ids),eq(project.companyId,companyId),sql`${project.status}<>'archived'`)).orderBy(project.id).for('update');if(rows.length!==ids.length)throw new AccessDenied(409,'INVALID_RELATION');}
export async function clientAccess(db:Database,id:string){
 const [contact]=await db.select({version:companyContact.version}).from(companyContact).where(eq(companyContact.id,id));if(!contact)throw new AccessDenied(404,'NOT_FOUND');
 const [link]=await db.select({userId:user.id,name:user.name,email:user.email,status:profile.status}).from(contactClientLink).innerJoin(user,eq(user.id,contactClientLink.clientUserId)).innerJoin(profile,eq(profile.userId,user.id)).where(eq(contactClientLink.contactId,id));
 const [pending]=link?await db.select({id:invitation.id,state:invitation.state,delivery:mailOutbox.state}).from(invitation).leftJoin(mailOutbox,eq(mailOutbox.invitationId,invitation.id)).where(and(eq(invitation.userId,link.userId),eq(invitation.state,'pending'))):[];
 return {...contact,link:link??null,invitation:pending??null};
}
export function inviteContactClient(db:Database,actor:Actor,id:string,input:z.infer<typeof contactClientInvitation>,key:string,options:UserOptions){return translate(()=>businessMutation(db,actor,'clients.invite','POST /contacts/'+id+'/client-invitation',input,key,async tx=>{
 const contact=await locked(tx,id,input.version);await validProjects(tx,contact.companyId,input.projectIds);
 const [link]=await tx.select().from(contactClientLink).where(eq(contactClientLink.contactId,id));let response:{userId:string;invitationId:string;status:string;delivery:string};
 if(link){const [account]=await tx.select({email:user.email,status:profile.status}).from(user).innerJoin(profile,eq(profile.userId,user.id)).where(eq(user.id,link.clientUserId));if(account?.status!=='pending')throw new AccessDenied(409,'INVALID_STATE');response=await issue(tx,link.clientUserId,account.email,options);}
 else{if(!contact.email||!z.email().safeParse(contact.email).success)throw new AccessDenied(400,'CONTACT_EMAIL_REQUIRED');response=await provisionPendingUser(tx,{name:contact.name,email:contact.email.toLowerCase(),kind:'client',globalRole:'none',memberships:[]},options);await tx.insert(contactClientLink).values({contactId:id,companyId:contact.companyId,clientUserId:response.userId});}
 await tx.insert(clientProject).values(input.projectIds.map(projectId=>({projectId,companyId:contact.companyId,clientUserId:response.userId}))).onConflictDoUpdate({target:[clientProject.clientUserId,clientProject.projectId],set:{active:true,version:sql`${clientProject.version}+1`}});
 await changed(tx,actor,id,'invited');return {...response,version:contact.version+1};
},['clients.assign','projects.read_global']));}
export function linkContactClient(db:Database,actor:Actor,id:string,input:z.infer<typeof contactClientLinkInput>,key:string){return translate(()=>businessMutation(db,actor,'clients.link','PUT /contacts/'+id+'/client-link',input,key,async tx=>{
 const context=await loadAccessContext(tx,actor.id);if(context.globalRole!=='admin')throw new AccessDenied(403,'FORBIDDEN');const contact=await locked(tx,id,input.version);
 const [person]=await tx.select().from(profile).where(eq(profile.userId,input.clientUserId)).for('update');if(person?.kind!=='client'||person.status!=='active')throw new AccessDenied(409,'INVALID_RELATION');
 await tx.insert(contactClientLink).values({contactId:id,companyId:contact.companyId,clientUserId:person.userId});await changed(tx,actor,id,'linked');return clientAccess(tx,id);
}));}
export function assignContactProject(db:Database,actor:Actor,id:string,projectId:string,input:z.infer<typeof contactClientAssignment>,key:string){return translate(()=>businessMutation(db,actor,'clients.assign','PUT /contacts/'+id+'/client-projects/'+projectId,input,key,async tx=>{
 const contact=await locked(tx,id,input.version);const [link]=await tx.select().from(contactClientLink).where(eq(contactClientLink.contactId,id));if(!link)throw new AccessDenied(409,'CLIENT_LINK_REQUIRED');
 const [row]=await tx.select().from(project).where(and(eq(project.id,projectId),eq(project.companyId,contact.companyId))).for('update');if(!row)throw new AccessDenied(404,'NOT_FOUND');if(input.active)await validProjects(tx,contact.companyId,[projectId]);
 if(input.active)await tx.insert(clientProject).values({clientUserId:link.clientUserId,projectId,companyId:contact.companyId}).onConflictDoUpdate({target:[clientProject.clientUserId,clientProject.projectId],set:{active:true,version:sql`${clientProject.version}+1`}});
 else{const rows=await tx.update(clientProject).set({active:false,version:sql`${clientProject.version}+1`}).where(and(eq(clientProject.clientUserId,link.clientUserId),eq(clientProject.projectId,projectId))).returning();if(!rows.length)throw new AccessDenied(404,'NOT_FOUND');}
 await changed(tx,actor,id,input.active?'project.granted':'project.revoked');return {version:contact.version+1};
},['projects.read_global']));}
export async function contactClientProjects(db:Database,id:string,input:{page:number;pageSize:number}){return db.transaction(async tx=>{
 const [contact]=await tx.select().from(companyContact).where(eq(companyContact.id,id));if(!contact)throw new AccessDenied(404,'NOT_FOUND');
 const condition=sql`a.client_user_id IN (SELECT client_user_id FROM contact_client_link WHERE contact_id=${id})`;
 const counts=await tx.execute<{total:number}>(sql`SELECT count(*)::int total FROM client_project a WHERE ${condition}`),total=counts.rows[0]!.total,page=Math.min(input.page,Math.max(1,Math.ceil(total/input.pageSize)));
 const rows=await tx.execute(sql`SELECT p.id AS "projectId",p.name,p.status,a.active,a.version FROM client_project a JOIN project p ON p.id=a.project_id WHERE ${condition} ORDER BY p.name,p.id LIMIT ${input.pageSize} OFFSET ${(page-1)*input.pageSize}`);
 return {version:contact.version,items:rows.rows,total,page,pageSize:input.pageSize};
},{isolationLevel:'repeatable read',accessMode:'read only'});}
export async function clientCandidates(db:Database,input:{q:string;page:number;pageSize:number}){return db.transaction(async tx=>{
 const pattern='%'+input.q.replace(/[\\%_]/g,'\\$&')+'%';const condition=sql`p.kind='client' AND p.status='active' AND NOT EXISTS(SELECT 1 FROM contact_client_link l WHERE l.client_user_id=u.id) AND (u.name ILIKE ${pattern} OR u.email ILIKE ${pattern})`;
 const counts=await tx.execute<{total:number}>(sql`SELECT count(*)::int total FROM "user" u JOIN user_profile p ON p.user_id=u.id WHERE ${condition}`),total=counts.rows[0]!.total,page=Math.min(input.page,Math.max(1,Math.ceil(total/input.pageSize)));
 const rows=await tx.execute(sql`SELECT u.id,u.name,u.email FROM "user" u JOIN user_profile p ON p.user_id=u.id WHERE ${condition} ORDER BY u.name,u.id LIMIT ${input.pageSize} OFFSET ${(page-1)*input.pageSize}`);return {items:rows.rows,total,page,pageSize:input.pageSize};
},{isolationLevel:'repeatable read',accessMode:'read only'});}
