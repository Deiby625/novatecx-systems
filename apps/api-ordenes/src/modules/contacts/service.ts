import {and,eq,isNull,sql} from 'drizzle-orm';
import {z} from 'zod';
import {company,companyContact,auditEvent} from '@novatecx/database';
import {contactCreate,contactUpdate} from '@novatecx/contracts';
import type {Database} from '../../../../../packages/database/src/client';
import {AccessDenied} from '../../authorization/policy';
import type {Actor} from '../users/service';
import {businessMutation} from '../business/mutations';
import {contactDetail} from './repository';
async function audit(db:Database,actor:Actor,id:string,action:string){await db.insert(auditEvent).values({actorId:actor.id,action:'contact.'+action,targetType:'contact',targetId:id,outcome:'success',safeChanges:{action},requestId:actor.requestId});}
async function lockCompany(db:Database,id:string){const [parent]=await db.select().from(company).where(eq(company.id,id)).for('update');if(!parent)throw new AccessDenied(404,'NOT_FOUND');return parent;}
export function createContact(db:Database,actor:Actor,input:z.infer<typeof contactCreate>,key:string){return businessMutation(db,actor,'contacts.create','POST /contacts',input,key,async tx=>{
 const parent=await lockCompany(tx,input.companyId);if(parent.archivedAt)throw new AccessDenied(409,'INVALID_STATE');const [row]=await tx.insert(companyContact).values(input).returning();await audit(tx,actor,row!.id,'created');return contactDetail(tx,row!.id);
},['companies.read']);}
export function updateContact(db:Database,actor:Actor,id:string,input:z.infer<typeof contactUpdate>){return businessMutation(db,actor,'contacts.update','PATCH /contacts/'+id,input,undefined,async tx=>{
 const current=await contactDetail(tx,id),parent=await lockCompany(tx,current.companyId);if(current.version!==input.version)throw new AccessDenied(409,'VERSION_CONFLICT');if(current.archivedAt||parent.archivedAt)throw new AccessDenied(409,'INVALID_STATE');await tx.update(companyContact).set({...input,version:input.version+1,updatedAt:new Date()}).where(eq(companyContact.id,id));await audit(tx,actor,id,'updated');return contactDetail(tx,id);
});}
export function archiveContact(db:Database,actor:Actor,id:string,version:number,archive:boolean,key:string){return businessMutation(db,actor,'contacts.archive','POST /contacts/'+id+(archive?'/archive':'/restore'),{version},key,async tx=>{
 const current=await contactDetail(tx,id),parent=await lockCompany(tx,current.companyId);if(current.version!==version)throw new AccessDenied(409,'VERSION_CONFLICT');if(Boolean(current.archivedAt)===archive||(!archive&&parent.archivedAt))throw new AccessDenied(409,'INVALID_STATE');await tx.update(companyContact).set({archivedAt:archive?new Date():null,version:version+1,updatedAt:new Date()}).where(eq(companyContact.id,id));await audit(tx,actor,id,archive?'archived':'restored');return contactDetail(tx,id);
});}
export async function archiveCompanyContacts(db:Database,actor:Actor,companyId:string){
 const rows=await db.update(companyContact).set({archivedAt:new Date(),updatedAt:new Date(),version:sql`${companyContact.version}+1`}).where(and(eq(companyContact.companyId,companyId),isNull(companyContact.archivedAt))).returning();
 if(rows.length)await db.insert(auditEvent).values(rows.map(row=>({actorId:actor.id,action:'contact.archived_with_company',targetType:'contact',targetId:row.id,outcome:'success',safeChanges:{action:'archived_with_company'},requestId:actor.requestId})));
}

