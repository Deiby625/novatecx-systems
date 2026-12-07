import {archiveCompanyContacts} from '../contacts/service';
import {eq,sql} from 'drizzle-orm';
import {z} from 'zod';
import {company,auditEvent} from '@novatecx/database';
import {companyCreate,companyUpdate} from '@novatecx/contracts';
import type {Database} from '../../../../../packages/database/src/client';
import {AccessDenied} from '../../authorization/policy';
import type {Actor} from '../users/service';
import {businessMutation} from '../business/mutations';
async function conflict<T>(work:()=>Promise<T>):Promise<T>{try{return await work();}catch(error){const e=error as {code?:string;cause?:{code?:string}};if(e.code==='23505'||e.cause?.code==='23505')throw new AccessDenied(409,'DUPLICATE');throw error;}}
async function audit(db:Database,actor:Actor,id:string,action:string){await db.insert(auditEvent).values({actorId:actor.id,action:'company.'+action,targetType:'company',targetId:id,outcome:'success',safeChanges:{action},requestId:actor.requestId});}
export function createCompany(db:Database,actor:Actor,input:z.infer<typeof companyCreate>,key:string){return conflict(()=>businessMutation(db,actor,'companies.create','POST /companies',input,key,async tx=>{const [row]=await tx.insert(company).values(input).returning();await audit(tx,actor,row!.id,'created');return row!;}));}
export function updateCompany(db:Database,actor:Actor,id:string,input:z.infer<typeof companyUpdate>){return conflict(()=>businessMutation(db,actor,'companies.update','PATCH /companies/'+id,input,undefined,async tx=>{
 const [current]=await tx.select().from(company).where(eq(company.id,id)).for('update');if(!current)throw new AccessDenied(404,'NOT_FOUND');if(current.version!==input.version)throw new AccessDenied(409,'VERSION_CONFLICT');if(current.archivedAt)throw new AccessDenied(409,'INVALID_STATE');
 const [row]=await tx.update(company).set({...input,version:input.version+1,updatedAt:new Date()}).where(eq(company.id,id)).returning();await audit(tx,actor,id,'updated');return row!;
}));}
export function archiveCompany(db:Database,actor:Actor,id:string,version:number,archive:boolean,key:string){return businessMutation(db,actor,'companies.archive','POST /companies/'+id+(archive?'/archive':'/restore'),{version},key,async tx=>{
 const [current]=await tx.select().from(company).where(eq(company.id,id)).for('update');if(!current)throw new AccessDenied(404,'NOT_FOUND');if(current.version!==version)throw new AccessDenied(409,'VERSION_CONFLICT');if(Boolean(current.archivedAt)===archive)throw new AccessDenied(409,'INVALID_STATE');
 if(archive){const active=await tx.execute(sql`select 1 from project where company_id=${id} and status<>'archived' limit 1`);if(active.rows.length)throw new AccessDenied(409,'COMPANY_HAS_PROJECTS');}
 if(archive)await archiveCompanyContacts(tx,actor,id);const [row]=await tx.update(company).set({archivedAt:archive?new Date():null,version:version+1,updatedAt:new Date()}).where(eq(company.id,id)).returning();await audit(tx,actor,id,archive?'archived':'restored');return row!;
});}

