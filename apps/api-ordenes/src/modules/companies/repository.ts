import {and,eq,isNull,isNotNull,ilike,or,sql,asc,desc} from 'drizzle-orm';
import {z} from 'zod';
import {company} from '@novatecx/database';
import {companyList} from '@novatecx/contracts';
import type {Database} from '../../../../../packages/database/src/client';
import {AccessDenied} from '../../authorization/policy';
export async function companyDetail(db:Database,id:string,scope?:string){const [row]=await db.select().from(company).where(and(eq(company.id,id),companyScope(scope)));if(!row)throw new AccessDenied(404,'NOT_FOUND');return row;}
export async function listCompanies(db:Database,input:z.infer<typeof companyList>,scope?:string){
 return db.transaction(async tx=>{
  const literal=input.q.replace(/[\\%_]/g,'\\$&');
  const where=and(companyScope(scope),input.status==='all'?undefined:input.status==='active'?isNull(company.archivedAt):isNotNull(company.archivedAt),input.q?or(ilike(company.name,'%'+literal+'%'),(/^[0-9kK]+$/.test(input.q.replace(/[.\s-]/g,''))?ilike(company.rut,'%'+input.q.replace(/[.\s-]/g,'')+'%'):undefined)):undefined);
  const [count]=await tx.select({total:sql<number>`count(*)::int`}).from(company).where(where);const total=count!.total,page=Math.min(input.page,Math.max(1,Math.ceil(total/input.pageSize)));const order=input.direction==='asc'?asc:desc;
  const items=await tx.select().from(company).where(where).orderBy(order(input.sort==='name'?company.name:company.createdAt),order(company.id)).limit(input.pageSize).offset((page-1)*input.pageSize);
  return {items,total,page,pageSize:input.pageSize};
 },{isolationLevel:'repeatable read',accessMode:'read only'});
}


function companyScope(scope?:string){return scope?sql`exists(select 1 from project p join project_area pa on pa.project_id=p.id where p.company_id=${company.id} and pa.area_id=${scope})`:undefined;}
