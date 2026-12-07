import {and,eq,sql,asc,desc,ilike,or} from 'drizzle-orm';
import type {Database} from '../../../../../packages/database/src/client';
import {project,projectArea} from '../../../../../packages/database/src/schema/projects';
import {area,company} from '@novatecx/database';
import type {ProjectSummary} from '@novatecx/contracts';
import {AccessDenied,type AccessContext} from '../../authorization/policy';

// Global reads require administrator or an explicit global grant. Never union area permissions.
export async function projectScope(db:Database,context:AccessContext,areaId?:string){
 if(context.kind!=='internal')throw new AccessDenied(403,'FORBIDDEN');
 if(!areaId){if((context.globalRole==='admin'||context.globalPermissions?.includes('projects.read_global')))return;throw new AccessDenied(400,'AREA_REQUIRED');}
 if(context.globalRole!=='admin'&&!context.globalPermissions?.includes('projects.read_global')&&!context.memberships.some(m=>m.areaId===areaId&&m.permissions.includes('projects.read')))throw new AccessDenied(404,'NOT_FOUND');
 const [exists]=await db.select({id:area.id}).from(area).where(and(eq(area.id,areaId),eq(area.active,true)));
 if(!exists)throw new AccessDenied(404,'NOT_FOUND');
 return areaId;
}
export async function listProjects(db:Database,scope:string|undefined,input:{page:number;pageSize:number;q:string;sort:'name'|'createdAt';direction:'asc'|'desc';companyId?:string|undefined;status?:string|undefined}){
 // Repeatable-read makes the scoped total and page agree even during concurrent updates.
 return db.transaction(async tx=>{
  const scopeSql=scope?sql`and ${area.id}=${scope}`:sql``;
  const visible=sql`exists(select 1 from ${projectArea} join ${area} on ${area.id}=${projectArea.areaId} where ${projectArea.projectId}=${project.id} and ${area.active}=true ${scopeSql})`;
  const search=input.q?or(ilike(project.name,'%'+input.q.replace(/[\\%_]/g,'\\$&')+'%'),ilike(project.code,'%'+input.q.replace(/[\\%_]/g,'\\$&')+'%')):undefined;
  const where=and(visible,search,input.companyId?eq(project.companyId,input.companyId):undefined,input.status&&input.status!=='all'?eq(project.status,input.status as typeof project.$inferSelect.status):undefined);
  const [count]=await tx.select({total:sql<number>`count(*)::int`}).from(project).where(where);
  const total=count!.total,page=Math.min(input.page,Math.max(1,Math.ceil(total/input.pageSize)));
  const order=input.direction==='asc'?asc:desc;
  const items=await tx.select({id:project.id,name:project.name,status:project.status,createdAt:project.createdAt,code:project.code,version:project.version,company:{id:company.id,name:company.name},
   areas:sql<ProjectSummary['areas']>`(select jsonb_agg(jsonb_build_object('sectionId',"project_area"."id",'id',"area"."id",'name',"area"."name") order by "area"."name","area"."id") from "project_area" join "area" on "area"."id"="project_area"."area_id" where "project_area"."project_id"="project"."id" and "area"."active"=true ${scopeSql})`,
  }).from(project).innerJoin(company,eq(company.id,project.companyId)).where(where).orderBy(order(input.sort==='name'?project.name:project.createdAt),order(project.id)).limit(input.pageSize).offset((page-1)*input.pageSize);
  return {items,total,page,pageSize:input.pageSize};
 },{isolationLevel:'repeatable read',accessMode:'read only'});
}
export async function getProjectSection(db:Database,projectId:string,areaId:string){
 const [result]=await db.select({id:projectArea.id,description:projectArea.description,version:projectArea.version,project:{id:project.id,name:project.name,status:project.status,createdAt:project.createdAt},area:{id:area.id,name:area.name}}).from(project).innerJoin(projectArea,eq(projectArea.projectId,project.id)).innerJoin(area,eq(area.id,projectArea.areaId)).where(and(eq(project.id,projectId),eq(area.id,areaId),eq(area.active,true)));
 if(!result)throw new AccessDenied(404,'NOT_FOUND');
 return result;
}

export async function getProject(db:Database,projectId:string,scope?:string){
 const scopeSql=scope?sql`and a.id=${scope}`:sql``;
 const [row]=await db.select({id:project.id,name:project.name,status:project.status,createdAt:project.createdAt,companyId:project.companyId,companyName:company.name,code:project.code,description:project.description,startDate:project.startDate,endDate:project.endDate,version:project.version,
 areas:sql<ProjectSummary['areas']>`(select jsonb_agg(jsonb_build_object('id',a.id,'name',a.name,'sectionId',pa.id) order by a.name,a.id) from project_area pa join area a on a.id=pa.area_id where pa.project_id=${project.id} and a.active=true ${scopeSql})`
 }).from(project).innerJoin(company,eq(company.id,project.companyId)).where(and(eq(project.id,projectId),sql`exists(select 1 from project_area pa join area a on a.id=pa.area_id where pa.project_id=${project.id} and a.active=true ${scopeSql})`));
 if(!row)throw new AccessDenied(404,'NOT_FOUND');return row;
}
export async function getProjectContacts(db:Database,projectId:string,scope:string|undefined,input:{page:number;pageSize:number}){
 return db.transaction(async tx=>{
  await getProject(tx as unknown as Database,projectId,scope);
  const visible=sql`pc.project_id=${projectId} ${scope?sql`and (pc.project_area_id is null or exists(select 1 from project_area pa where pa.id=pc.project_area_id and pa.area_id=${scope}))`:sql``}`;
  const count=await tx.execute<{total:number}>(sql`select count(*)::int total from project_contact pc where ${visible}`);
  const total=count.rows[0]!.total,page=Math.min(input.page,Math.max(1,Math.ceil(total/input.pageSize)));
  const rows=await tx.execute(sql`select c.id,c.name,c.position,c.external_area as "externalArea",c.email,c.phone,c.archived_at as "archivedAt",pc.project_area_id as "projectAreaId" from project_contact pc join company_contact c on c.id=pc.contact_id where ${visible} order by c.name,c.id limit ${input.pageSize} offset ${(page-1)*input.pageSize}`);
  return {items:rows.rows,total,page,pageSize:input.pageSize};
 },{isolationLevel:'repeatable read',accessMode:'read only'});
}
