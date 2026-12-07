import {and,eq,isNull,isNotNull,ilike,or,sql,asc,desc,getTableColumns} from 'drizzle-orm';
import {z} from 'zod';
import {companyContact,company} from '@novatecx/database';
import {contactList} from '@novatecx/contracts';
import type {Database} from '../../../../../packages/database/src/client';
import {AccessDenied} from '../../authorization/policy';
export async function contactDetail(db:Database,id:string,scope?:string){const [row]=await db.select({...getTableColumns(companyContact),companyName:company.name}).from(companyContact).innerJoin(company,eq(company.id,companyContact.companyId)).where(and(eq(companyContact.id,id),contactScope(scope)));if(!row)throw new AccessDenied(404,'NOT_FOUND');return row;}
export async function listContacts(db:Database,input:z.infer<typeof contactList>,scope?:string){
 return db.transaction(async tx=>{
  const literal=input.q.replace(/[\\%_]/g,'\\$&'),where=and(contactScope(scope),input.companyId?eq(companyContact.companyId,input.companyId):undefined,input.status==='all'?undefined:input.status==='active'?isNull(companyContact.archivedAt):isNotNull(companyContact.archivedAt),input.q?or(ilike(companyContact.name,'%'+literal+'%'),ilike(companyContact.email,'%'+literal+'%')):undefined);
  const [count]=await tx.select({total:sql<number>`count(*)::int`}).from(companyContact).where(where);const total=count!.total,page=Math.min(input.page,Math.max(1,Math.ceil(total/input.pageSize))),order=input.direction==='asc'?asc:desc;
  const items=await tx.select({...getTableColumns(companyContact),companyName:company.name}).from(companyContact).innerJoin(company,eq(company.id,companyContact.companyId)).where(where).orderBy(order(input.sort==='name'?companyContact.name:companyContact.createdAt),order(companyContact.id)).limit(input.pageSize).offset((page-1)*input.pageSize);
  return {items,total,page,pageSize:input.pageSize};
 },{isolationLevel:'repeatable read',accessMode:'read only'});
}

function contactScope(scope?:string){return scope?sql`exists(select 1 from project_contact pc join project_area pa on pa.project_id=pc.project_id where pc.contact_id=${companyContact.id} and pa.area_id=${scope} and (pc.project_area_id is null or pc.project_area_id=pa.id))`:undefined;}
