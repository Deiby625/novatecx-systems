import {and,eq,lte,sql,asc,desc} from 'drizzle-orm';
import type {Database} from '../../../../../packages/database/src/client';
import {clientProject,clientPublication,publicationDocument} from '../../../../../packages/database/src/schema/publications';
import {project} from '../../../../../packages/database/src/schema/projects';
import {profile} from '@novatecx/database';
import type {PublishedDocument} from '@novatecx/contracts';
import {AccessDenied,type AccessContext} from '../../authorization/policy';
type Page={page:number;pageSize:number};
export function requireClient(context:AccessContext){if(context.kind!=='client')throw new AccessDenied(403,'FORBIDDEN');}
const assignment=(context:AccessContext)=>and(sql`exists(select 1 from contact_client_link l join company_contact cc on cc.id=l.contact_id where l.client_user_id=${clientProject.clientUserId} and l.company_id=${clientProject.companyId} and cc.archived_at is null)`,sql`exists(select 1 from project p join company c on c.id=p.company_id where p.id=${clientProject.projectId} and p.status<>'archived' and c.archived_at is null)`,eq(clientProject.clientUserId,context.userId),eq(clientProject.active,true),eq(profile.kind,'client'),eq(profile.status,'active'));
const published=()=>and(eq(clientPublication.state,'published'),lte(clientPublication.publishedAt,new Date()));
const boundedPage=(page:Page,total:number)=>Math.min(page.page,Math.max(1,Math.ceil(total/page.pageSize)));

export async function listClientProjects(db:Database,context:AccessContext,input:Page){
 requireClient(context);
 return db.transaction(async tx=>{
  const [count]=await tx.select({total:sql<number>`count(*)::int`}).from(clientProject).innerJoin(profile,eq(profile.userId,clientProject.clientUserId)).where(assignment(context));
  const total=count!.total,page=boundedPage(input,total);
  const items=await tx.select({id:project.id,title:project.name}).from(project).innerJoin(clientProject,eq(clientProject.projectId,project.id)).innerJoin(profile,eq(profile.userId,clientProject.clientUserId)).where(assignment(context)).orderBy(asc(project.name),asc(project.id)).limit(input.pageSize).offset((page-1)*input.pageSize);
  return {items,total,page,pageSize:input.pageSize};
 },{isolationLevel:'repeatable read',accessMode:'read only'});
}
export async function getClientProgress(db:Database,context:AccessContext,projectId:string,input:Page){
 requireClient(context);
 return db.transaction(async tx=>{
  const [visible]=await tx.select({projectId:project.id,title:project.name}).from(project).innerJoin(clientProject,eq(clientProject.projectId,project.id)).innerJoin(profile,eq(profile.userId,clientProject.clientUserId)).where(and(assignment(context),eq(project.id,projectId)));
  if(!visible)throw new AccessDenied(404,'NOT_FOUND');
  const where=and(eq(clientPublication.projectId,projectId),published());
  const [count]=await tx.select({total:sql<number>`count(*)::int`}).from(clientPublication).where(where);
  const total=count!.total,page=boundedPage(input,total);
  const publications=await tx.select({id:clientPublication.id,areaLabel:clientPublication.areaLabel,title:clientPublication.title,summary:clientPublication.summary,progressPercent:clientPublication.progressPercent,publishedAt:clientPublication.publishedAt,
   documents:sql<PublishedDocument[]>`coalesce((select jsonb_agg(jsonb_build_object('id',"publication_document"."id",'displayName',"publication_document"."display_name") order by "publication_document"."display_name","publication_document"."id") from "publication_document" where "publication_document"."publication_id"="client_publication"."id"),'[]'::jsonb)`,
  }).from(clientPublication).where(where).orderBy(desc(clientPublication.publishedAt),desc(clientPublication.id)).limit(input.pageSize).offset((page-1)*input.pageSize);
  return {...visible,publications,total,page,pageSize:input.pageSize};
 },{isolationLevel:'repeatable read',accessMode:'read only'});
}
export async function getClientDocument(db:Database,context:AccessContext,documentId:string){
 requireClient(context);
 const [document]=await db.select({key:publicationDocument.privateObjectKey,name:publicationDocument.displayName}).from(publicationDocument).innerJoin(clientPublication,eq(clientPublication.id,publicationDocument.publicationId)).innerJoin(clientProject,eq(clientProject.projectId,clientPublication.projectId)).innerJoin(profile,eq(profile.userId,clientProject.clientUserId)).where(and(eq(publicationDocument.id,documentId),assignment(context),published()));
 if(!document)throw new AccessDenied(404,'NOT_FOUND');
 return document;
}
