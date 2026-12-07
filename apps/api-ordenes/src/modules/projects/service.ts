import {and,eq,inArray,sql} from 'drizzle-orm';
import {z} from 'zod';
import {schema,type Database} from '../../../../../packages/database/src/client';
import {projectCreate,projectUpdate,projectTransition,projectAreasUpdate,projectAreaUpdate,projectContactUpdate} from '@novatecx/contracts';
import {AccessDenied} from '../../authorization/policy';
import type {Actor} from '../users/service';
import {businessMutation} from '../business/mutations';
import {getProject,getProjectSection} from './repository';
const {project,projectArea,projectContact,company,companyContact,area,auditEvent}=schema;
async function translated<T>(run:()=>Promise<T>):Promise<T>{try{return await run();}catch(e){const error=e as {code?:string;cause?:{code?:string}};const code=error.cause?.code??error.code;if(code==='23505')throw new AccessDenied(409,'DUPLICATE');if(code==='23503'||code==='23514')throw new AccessDenied(409,'INVALID_RELATION');throw e;}}
async function audit(tx:Database,actor:Actor,id:string,action:string){await tx.insert(auditEvent).values({actorId:actor.id,action:'project.'+action,targetType:'project',targetId:id,outcome:'success',safeChanges:{action},requestId:actor.requestId});}
async function locked(tx:Database,id:string,version?:number,allowArchived=false){const [row]=await tx.select().from(project).where(eq(project.id,id)).for('update');if(!row)throw new AccessDenied(404,'NOT_FOUND');if(version!==undefined&&row.version!==version)throw new AccessDenied(409,'VERSION_CONFLICT');if(!allowArchived&&row.status==='archived')throw new AccessDenied(409,'INVALID_STATE');return row;}
async function activeAreas(tx:Database,ids:string[]){const rows=await tx.select({id:area.id}).from(area).where(and(inArray(area.id,ids),eq(area.active,true)));if(rows.length!==ids.length)throw new AccessDenied(409,'INVALID_RELATION');}
async function bump(tx:Database,id:string){await tx.update(project).set({version:sql`${project.version}+1`,updatedAt:new Date()}).where(eq(project.id,id));}
export function createProject(db:Database,actor:Actor,input:z.infer<typeof projectCreate>,key:string){return translated(()=>businessMutation(db,actor,'projects.create','POST /projects',input,key,async tx=>{
 const [parent]=await tx.select().from(company).where(and(eq(company.id,input.companyId),sql`${company.archivedAt} is null`)).for('update');if(!parent)throw new AccessDenied(409,'INVALID_RELATION');
 await activeAreas(tx,input.areaIds);const {areaIds,...fields}=input;const [row]=await tx.insert(project).values(fields).returning();await tx.insert(projectArea).values(areaIds.map(areaId=>({projectId:row!.id,areaId})));await audit(tx,actor,row!.id,'created');return getProject(tx,row!.id);
},['companies.read']));}
export function updateProject(db:Database,actor:Actor,id:string,input:z.infer<typeof projectUpdate>){return translated(()=>businessMutation(db,actor,'projects.update_global','PATCH /projects/'+id,input,undefined,async tx=>{
 const current=await locked(tx,id,input.version);const next={...current,...input};if(next.startDate&&next.endDate&&next.endDate<next.startDate)throw new AccessDenied(400,'INVALID_DATES');
 await tx.update(project).set({...input,version:input.version+1,updatedAt:new Date()}).where(eq(project.id,id));await audit(tx,actor,id,'updated');return getProject(tx,id);
}));}
export function transitionProject(db:Database,actor:Actor,id:string,input:z.infer<typeof projectTransition>,key:string){return businessMutation(db,actor,async tx=>{const current=await locked(tx,id,undefined,true);return current.status==='archived'||input.status==='archived'?'projects.archive':'projects.update_global';},'POST /projects/'+id+'/transition',input,key,async tx=>{
 const current=await locked(tx,id,input.version,true);const allowed:Record<string,string[]>={planned:['active','archived'],active:['completed','archived'],completed:['active','archived'],archived:['planned','active']};
 if(!allowed[current.status]!.includes(input.status))throw new AccessDenied(409,'INVALID_STATE');
 await tx.update(project).set({status:input.status,version:input.version+1,updatedAt:new Date()}).where(eq(project.id,id));await audit(tx,actor,id,'status.'+input.status);return getProject(tx,id);
});}
export function changeProjectAreas(db:Database,actor:Actor,id:string,input:z.infer<typeof projectAreasUpdate>,key:string){return translated(()=>businessMutation(db,actor,'projects.manage_relations','PUT /projects/'+id+'/areas',input,key,async tx=>{
 await locked(tx,id,input.version);await activeAreas(tx,input.areaIds);const current=await tx.select().from(projectArea).where(eq(projectArea.projectId,id));
 for(const section of current.filter(s=>!input.areaIds.includes(s.areaId))){
  const content=await tx.execute(sql`select 1 where exists(select 1 from client_publication where project_area_id=${section.id}) or exists(select 1 from project_contact where project_area_id=${section.id})`);
  if(section.description||content.rows.length)throw new AccessDenied(409,'AREA_HAS_CONTENT');await tx.delete(projectArea).where(eq(projectArea.id,section.id));
 }
 const added=input.areaIds.filter(a=>!current.some(s=>s.areaId===a));if(added.length)await tx.insert(projectArea).values(added.map(areaId=>({projectId:id,areaId})));
 await bump(tx,id);await audit(tx,actor,id,'areas.updated');return getProject(tx,id);
}));}
export function updateProjectArea(db:Database,actor:Actor,id:string,areaId:string,input:z.infer<typeof projectAreaUpdate>,global:boolean){return businessMutation(db,actor,global?'projects.update_global':'projects.update_area','PATCH /projects/'+id+'/areas/'+areaId,input,undefined,async tx=>{
 await locked(tx,id);const section=await getProjectSection(tx,id,areaId);if(section.version!==input.version)throw new AccessDenied(409,'VERSION_CONFLICT');
 await tx.update(projectArea).set({description:input.description,version:input.version+1}).where(eq(projectArea.id,section.id));await audit(tx,actor,id,'area.updated');return getProjectSection(tx,id,areaId);
},[],global?undefined:areaId);}
export function assignProjectContact(db:Database,actor:Actor,id:string,contactId:string,input:z.infer<typeof projectContactUpdate>,key:string,remove=false){return translated(()=>businessMutation(db,actor,'projects.manage_relations',(remove?'DELETE':'PUT')+'/projects/'+id+'/contacts/'+contactId,input,key,async tx=>{
 const current=await locked(tx,id,input.version);
 if(remove){const rows=await tx.delete(projectContact).where(and(eq(projectContact.projectId,id),eq(projectContact.contactId,contactId))).returning();if(!rows.length)throw new AccessDenied(404,'NOT_FOUND');}
 else{
  const [contact]=await tx.select().from(companyContact).where(and(eq(companyContact.id,contactId),eq(companyContact.companyId,current.companyId),sql`${companyContact.archivedAt} is null`));if(!contact)throw new AccessDenied(409,'INVALID_RELATION');
  if(input.projectAreaId){const [section]=await tx.select().from(projectArea).innerJoin(area,eq(area.id,projectArea.areaId)).where(and(eq(projectArea.id,input.projectAreaId),eq(projectArea.projectId,id),eq(area.active,true)));if(!section)throw new AccessDenied(409,'INVALID_RELATION');}
  await tx.insert(projectContact).values({projectId:id,companyId:current.companyId,contactId,projectAreaId:input.projectAreaId}).onConflictDoUpdate({target:[projectContact.projectId,projectContact.contactId],set:{projectAreaId:input.projectAreaId}});
 }
 await bump(tx,id);await audit(tx,actor,id,remove?'contact.removed':'contact.assigned');return getProject(tx,id);
},['contacts.read']));}
