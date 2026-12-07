import {beforeEach,afterEach,expect,it} from 'vitest';
import {isolatedDatabase} from '../helpers/isolated-database';
let fixture:Awaited<ReturnType<typeof isolatedDatabase>>;
beforeEach(async()=>{fixture=await isolatedDatabase();});afterEach(async()=>{await fixture?.close();});
it('requires company and at least one area at commit',async()=>{
 const c=(await fixture.pool.query("INSERT INTO company(name,rut_normalized) VALUES ('Cliente','111111111') RETURNING id")).rows[0].id;
 await expect(fixture.pool.query("INSERT INTO project(company_id,name) VALUES($1,'Sin áreas')",[c])).rejects.toThrow();
 const area=(await fixture.pool.query("INSERT INTO area(code,name) VALUES ('test','Test') RETURNING id")).rows[0].id;
 const client=await fixture.pool.connect();try{await client.query('BEGIN');const p=(await client.query("INSERT INTO project(company_id,name) VALUES($1,'Válido') RETURNING id",[c])).rows[0].id;await client.query('INSERT INTO project_area(project_id,area_id) VALUES($1,$2)',[p,area]);await client.query('COMMIT');await expect(client.query('DELETE FROM project_area WHERE project_id=$1',[p])).rejects.toThrow();}finally{await client.query('ROLLBACK');client.release();}
});

import {randomBytes} from 'node:crypto';
import {eq} from 'drizzle-orm';
import {schema} from '../../../../packages/database/src/client';
import {projectCreate,projectAreasUpdate} from '@novatecx/contracts';
import {browser,totp} from '../helpers/auth';
import {createAuth} from '../../src/auth/config';
import {authRoutes} from '../../src/auth/routes';
import {createApp} from '../../src/http/app';
import {projectsRoutes} from '../../src/modules/projects/routes';
import {companiesRoutes} from '../../src/modules/companies/routes';
import {contactsRoutes} from '../../src/modules/contacts/routes';
import {createProject,updateProject,changeProjectAreas,assignProjectContact,transitionProject,updateProjectArea} from '../../src/modules/projects/service';
import {getProjectContacts} from '../../src/modules/projects/repository';
import {archiveCompany} from '../../src/modules/companies/service';
import {listClientProjects,getClientProgress} from '../../src/modules/client-projects/repository';
import type {AccessContext} from '../../src/authorization/policy';
const options={origin:'http://localhost:3000',secret:randomBytes(32).toString('hex'),securitySecret:randomBytes(32).toString('hex'),sendReset:async()=>{}};
async function setup(){
 const {db}=fixture,auth=createAuth(db,options),app=createApp({...options,checkDatabase:async()=>{}});app.route('/',authRoutes(db,auth,options));app.route('/',projectsRoutes(db,auth));app.route('/',companiesRoutes(db,auth));app.route('/',contactsRoutes(db,auth));const password='Synthetic-password-2026!';
 const {user}=await auth.api.createUser({body:{name:'Admin',email:'admin@example.test',password}});await db.insert(schema.profile).values({userId:user.id,status:'active',globalRole:'admin'});
 const client=browser(app);await client.request('/api/auth/sign-in/email',{email:user.email,password});const enrollment=await(await client.request('/api/auth/two-factor/enable',{password})).json();await client.request('/api/auth/two-factor/verify-totp',{code:totp(enrollment.totpURI)});const [session]=await db.select().from(schema.session).where(eq(schema.session.userId,user.id));
 const [company,other]=await db.insert(schema.company).values([{name:'Empresa',rut:'111111111'},{name:'Otra',rut:'123456785'}]).returning();const areas=await db.insert(schema.area).values([{code:'net',name:'Redes'},{code:'elec',name:'Eléctrica'}]).returning();
 const actor={id:user.id,sessionId:session!.id,requestId:crypto.randomUUID()},input=projectCreate.parse({name:'Proyecto',companyId:company!.id,areaIds:areas.map(a=>a.id)});
 return {actor,input,company:company!,other:other!,areas,client,app};
}
it('creates idempotently, detects concurrent edits, duplicate names/codes and immutable companies',async()=>{
 const {actor,input,client,other}=await setup(),key=crypto.randomUUID();const rows=await Promise.all([createProject(fixture.db,actor,input,key),createProject(fixture.db,actor,input,key)]);expect(rows[0].id).toBe(rows[1].id);
 const project=rows[0];const writes=await Promise.allSettled([1,2].map(()=>updateProject(fixture.db,actor,project.id,{version:1,description:'Nuevo'})));expect(writes.filter(r=>r.status==='fulfilled')).toHaveLength(1);
 await expect(createProject(fixture.db,actor,{...input,name:' proyecto '},crypto.randomUUID())).rejects.toMatchObject({code:'DUPLICATE'});
 expect((await client.request('/api/v1/projects/'+project.id,{version:2,companyId:other.id},'PATCH')).status).toBe(400);
 await expect(fixture.pool.query('UPDATE project SET company_id=$1 WHERE id=$2',[other.id,project.id])).rejects.toThrow();
 await expect(updateProject(fixture.db,actor,project.id,{version:2,startDate:'2026-12-04',endDate:'2026-01-01'})).rejects.toMatchObject({code:'INVALID_DATES'});
 await updateProject(fixture.db,actor,project.id,{version:2,code:'N-1'});await expect(createProject(fixture.db,actor,{...input,name:'Otro',code:'n-1'},crypto.randomUUID())).rejects.toMatchObject({code:'DUPLICATE'});
});
it('isolates common/exclusive contacts, enforces cross-company and cross-project FKs, and protects areas with content',async()=>{
 const {actor,input,company,other,areas}=await setup();let project=await createProject(fixture.db,actor,input,crypto.randomUUID());
 const contacts=await fixture.db.insert(schema.companyContact).values([{companyId:company.id,name:'General'},{companyId:company.id,name:'Solo Redes'},{companyId:company.id,name:'Solo Eléctrica'},{companyId:other.id,name:'Otra empresa'}]).returning();
 for(let i=0;i<3;i++)project=await assignProjectContact(fixture.db,actor,project.id,contacts[i]!.id,{version:project.version,projectAreaId:i?project.areas.find(a=>a.id===areas[i-1]!.id)!.sectionId!:null},crypto.randomUUID());
 const visible=await getProjectContacts(fixture.db,project.id,areas[0]!.id,{page:999,pageSize:10});expect(visible).toMatchObject({total:2,page:1});expect(JSON.stringify(visible)).not.toContain('Solo Eléctrica');
 await expect(assignProjectContact(fixture.db,actor,project.id,contacts[3]!.id,{version:project.version,projectAreaId:null},crypto.randomUUID())).rejects.toMatchObject({code:'INVALID_RELATION'});
 await expect(fixture.pool.query('INSERT INTO project_contact(project_id,company_id,contact_id) VALUES($1,$2,$3)',[project.id,company.id,contacts[3]!.id])).rejects.toThrow();
 const second=await createProject(fixture.db,actor,{...input,name:'Segundo'},crypto.randomUUID());await expect(assignProjectContact(fixture.db,actor,project.id,contacts[0]!.id,{version:project.version,projectAreaId:second.areas[0]!.sectionId!},crypto.randomUUID())).rejects.toMatchObject({code:'INVALID_RELATION'});
 await expect(changeProjectAreas(fixture.db,actor,project.id,{version:project.version,areaIds:[areas[0]!.id]},crypto.randomUUID())).rejects.toMatchObject({code:'AREA_HAS_CONTENT'});
 expect(projectAreasUpdate.safeParse({version:1,areaIds:[]}).success).toBe(false);
 await updateProjectArea(fixture.db,actor,second.id,areas[0]!.id,{version:1,description:'Trabajo de Redes'},true);await expect(changeProjectAreas(fixture.db,actor,second.id,{version:1,areaIds:[areas[1]!.id]},crypto.randomUUID())).rejects.toMatchObject({code:'AREA_HAS_CONTENT'});
});
it('archives atomically, blocks company archive and project writes, and never restores client access implicitly',async()=>{
 const {actor,input,company,areas}=await setup();let project=await createProject(fixture.db,actor,input,crypto.randomUUID());const userId=crypto.randomUUID();await fixture.db.insert(schema.user).values({id:userId,name:'Cliente',email:'client@example.test'});await fixture.db.insert(schema.profile).values({userId,kind:'client',status:'active'});const [contact]=await fixture.db.insert(schema.companyContact).values({companyId:company.id,name:'Cliente'}).returning();await fixture.db.insert(schema.contactClientLink).values({companyId:company.id,contactId:contact!.id,clientUserId:userId});await fixture.db.insert(schema.clientProject).values({clientUserId:userId,projectId:project.id,companyId:company.id});
 const context:AccessContext={userId,kind:'client',globalRole:'none',authorizationVersion:1,memberships:[]};expect((await listClientProjects(fixture.db,context,{page:1,pageSize:10})).total).toBe(1);
 await expect(archiveCompany(fixture.db,actor,company.id,1,true,crypto.randomUUID())).rejects.toMatchObject({code:'COMPANY_HAS_PROJECTS'});
 project=await transitionProject(fixture.db,actor,project.id,{version:project.version,status:'archived'},crypto.randomUUID());expect((await listClientProjects(fixture.db,context,{page:1,pageSize:10})).total).toBe(0);await expect(getClientProgress(fixture.db,context,project.id,{page:1,pageSize:10})).rejects.toMatchObject({code:'NOT_FOUND'});
 await expect(updateProjectArea(fixture.db,actor,project.id,areas[0]!.id,{version:1,description:'Prohibido'},true)).rejects.toMatchObject({code:'INVALID_STATE'});
 project=await transitionProject(fixture.db,actor,project.id,{version:project.version,status:'active'},crypto.randomUUID());expect((await listClientProjects(fixture.db,context,{page:1,pageSize:10})).total).toBe(0);
 await transitionProject(fixture.db,actor,project.id,{version:project.version,status:'archived'},crypto.randomUUID());await archiveCompany(fixture.db,actor,company.id,1,true,crypto.randomUUID());
});
it('reads contextual directories without leaking another area and never turns an area permission into global writes',async()=>{
 const {actor,input,company,other,areas,client}=await setup();const project=await createProject(fixture.db,actor,input,crypto.randomUUID());const [common,hidden]=await fixture.db.insert(schema.companyContact).values([{companyId:company.id,name:'General'},{companyId:company.id,name:'Secreto'}]).returning();await assignProjectContact(fixture.db,actor,project.id,common!.id,{version:1,projectAreaId:null},crypto.randomUUID());await assignProjectContact(fixture.db,actor,project.id,hidden!.id,{version:2,projectAreaId:project.areas.find(a=>a.id===areas[1]!.id)!.sectionId!},crypto.randomUUID());
 const [role]=await fixture.db.insert(schema.role).values({code:'technician',scope:'operational'}).returning();await fixture.db.insert(schema.areaRole).values({areaId:areas[0]!.id,roleId:role!.id});const [read]=await fixture.db.insert(schema.permission).values({module:'projects',action:'read'}).returning();await fixture.db.insert(schema.rolePermission).values({roleId:role!.id,permissionId:read!.id});await fixture.db.insert(schema.membership).values({userId:actor.id,areaId:areas[0]!.id,roleId:role!.id});await fixture.db.update(schema.profile).set({globalRole:'none'}).where(eq(schema.profile.userId,actor.id));
 const headers={'X-Area-Id':areas[0]!.id};expect(await(await client.request('/api/v1/companies',undefined,'GET',headers)).json()).toMatchObject({total:1,items:[{id:company.id}]});expect((await client.request('/api/v1/companies/'+other.id,undefined,'GET',headers)).status).toBe(404);expect(await(await client.request('/api/v1/contacts',undefined,'GET',headers)).json()).toMatchObject({total:1,items:[{id:common!.id}]});expect((await client.request('/api/v1/contacts/'+hidden!.id,undefined,'GET',headers)).status).toBe(404);
 expect((await client.request('/api/v1/projects/'+project.id,{version:3,name:'No'},'PATCH',headers)).status).toBe(403);expect((await client.request(`/api/v1/projects/${project.id}/areas/${areas[0]!.id}`,{version:1,description:'No'},'PATCH',headers)).status).toBe(403);
 const [update]=await fixture.db.select().from(schema.permission).where(eq(schema.permission.action,'update_area'));await fixture.db.insert(schema.rolePermission).values({roleId:role!.id,permissionId:update!.id});expect((await client.request(`/api/v1/projects/${project.id}/areas/${areas[0]!.id}`,{version:1,description:'Permitido'},'PATCH',headers)).status).toBe(200);
 await fixture.db.update(schema.membership).set({active:false});expect((await client.request('/api/v1/contacts',undefined,'GET',headers)).status).toBe(404);
});

import {readMigrationFiles} from 'drizzle-orm/migrator';
import {preflightBusiness} from '../../../../packages/database/src/preflight-business';
it('upgrades the 001 schema with existing accounts, without inventing companies or replacing accounts',async()=>{
 await fixture.close();fixture=await isolatedDatabase(4,10);const id=crypto.randomUUID();await fixture.pool.query('INSERT INTO "user"(id,name,email) VALUES($1,$2,$3)',[id,'Existing','existing@example.test']);
 for(const migration of readMigrationFiles({migrationsFolder:'packages/database/migrations'}).slice(10)){const client=await fixture.pool.connect();try{await client.query('BEGIN');for(const statement of migration.sql)await client.query(statement.replaceAll('"public".','"'+fixture.namespace+'".'));await client.query('COMMIT');}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}}
 expect((await fixture.pool.query('SELECT id FROM "user"')).rows).toEqual([{id}]);expect((await fixture.pool.query('SELECT count(*)::int total FROM company')).rows[0].total).toBe(0);expect(await preflightBusiness(fixture.pool)).toEqual({projectsWithoutCompany:0,assignmentsWithoutContact:0});
});
it('stops migration atomically when legacy projects have no approved company mapping',async()=>{
 await fixture.close();fixture=await isolatedDatabase(4,12);await fixture.pool.query("INSERT INTO project(name) VALUES('Existing unmapped')");expect((await preflightBusiness(fixture.pool)).projectsWithoutCompany).toBe(1);
 const migration=readMigrationFiles({migrationsFolder:'packages/database/migrations'})[12]!,client=await fixture.pool.connect();try{await client.query('BEGIN');await expect(client.query(migration.sql[0]!)).rejects.toThrow('company mapping');await client.query('ROLLBACK');}finally{client.release();}
 expect((await fixture.pool.query('SELECT name FROM project')).rows).toEqual([{name:'Existing unmapped'}]);expect((await fixture.pool.query("SELECT 1 FROM information_schema.columns WHERE table_schema=$1 AND table_name='project' AND column_name='company_id'",[fixture.namespace])).rows).toHaveLength(0);
});
it('uses separate transition grants and rechecks the original grant on idempotent replay',async()=>{
 const {actor,input}=await setup();const project=await createProject(fixture.db,actor,input,crypto.randomUUID());await fixture.db.update(schema.profile).set({globalRole:'none'}).where(eq(schema.profile.userId,actor.id));
 for(const capability of ['projects.read_global','projects.update_global']){const [permission]=await fixture.db.select().from(schema.globalPermission).where(eq(schema.globalPermission.capability,capability as 'projects.read_global'));await fixture.db.insert(schema.userGlobalPermission).values({userId:actor.id,permissionId:permission!.id});}
 const key=crypto.randomUUID();expect((await transitionProject(fixture.db,actor,project.id,{version:1,status:'active'},key)).status).toBe('active');expect((await transitionProject(fixture.db,actor,project.id,{version:1,status:'active'},key)).status).toBe('active');
 await expect(transitionProject(fixture.db,actor,project.id,{version:2,status:'archived'},crypto.randomUUID())).rejects.toMatchObject({code:'FORBIDDEN'});
 const [update]=await fixture.db.select().from(schema.globalPermission).where(eq(schema.globalPermission.capability,'projects.update_global'));await fixture.db.delete(schema.userGlobalPermission).where(eq(schema.userGlobalPermission.permissionId,update!.id));await expect(transitionProject(fixture.db,actor,project.id,{version:1,status:'active'},key)).rejects.toMatchObject({code:'FORBIDDEN'});
 const [archive]=await fixture.db.select().from(schema.globalPermission).where(eq(schema.globalPermission.capability,'projects.archive'));await fixture.db.insert(schema.userGlobalPermission).values({userId:actor.id,permissionId:archive!.id});await transitionProject(fixture.db,actor,project.id,{version:2,status:'archived'},crypto.randomUUID());const reopenKey=crypto.randomUUID();expect((await transitionProject(fixture.db,actor,project.id,{version:3,status:'active'},reopenKey)).status).toBe('active');expect((await transitionProject(fixture.db,actor,project.id,{version:3,status:'active'},reopenKey)).status).toBe('active');
});
