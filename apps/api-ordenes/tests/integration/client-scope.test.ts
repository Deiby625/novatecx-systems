import {randomBytes} from 'node:crypto';
import {beforeEach,afterEach,it,expect} from 'vitest';
import {eq} from 'drizzle-orm';
import {isolatedDatabase} from '../helpers/isolated-database';
import {browser} from '../helpers/auth';
import {schema} from '../../../../packages/database/src/client';
import {clientFixtures as f,seedClientFixtures,privateDocumentFixture} from '../../../../tests/helpers/client-fixtures';
import {createAuth} from '../../src/auth/config';
import {authRoutes} from '../../src/auth/routes';
import {createApp} from '../../src/http/app';
import {clientProjectsRoutes} from '../../src/modules/client-projects/routes';
const options={origin:'http://localhost:3000',secret:randomBytes(32).toString('hex'),securitySecret:randomBytes(32).toString('hex'),sendReset:async()=>{}};
let fixture:Awaited<ReturnType<typeof isolatedDatabase>>,files:Awaited<ReturnType<typeof privateDocumentFixture>>;
beforeEach(async()=>{fixture=await isolatedDatabase();files=await privateDocumentFixture();});
afterEach(async()=>{await files?.close();await fixture?.close();});
async function setup(storage=true){
 const {db}=fixture,auth=createAuth(db,options),app=createApp({...options,checkDatabase:async()=>{}});
 app.route('/',authRoutes(db,auth,options));app.route('/',clientProjectsRoutes(db,auth,storage?files:undefined));
 const users=[];
 for(const name of ['a','b','staff']){
  const email=name+'@example.test',password='Synthetic-password-2026!';
  const {user}=await auth.api.createUser({body:{name:'Misma empresa '+name,email,password}});
  await db.insert(schema.profile).values({userId:user.id,status:'active',kind:name==='staff'?'internal':'client'});
  const client=browser(app);await client.request('/api/auth/sign-in/email',{email,password});users.push({id:user.id,client});
 }
 await seedClientFixtures(fixture.pool,users[0]!.id,users[1]!.id);
 return {app,a:users[0]!,b:users[1]!,staff:users[2]!};
}
it('returns only assigned projects and explicit published fields, without internal aggregates',async()=>{
 const {a}=await setup();const response=await a.client.request('/api/v1/client/projects?page=999&pageSize=10');
 expect(response.status).toBe(200);expect(response.headers.get('cache-control')).toBe('no-store');
 const list=await response.json();expect(list).toMatchObject({total:2,page:1,pageSize:10});
 expect(list.items).toEqual([{id:f.projectA,title:'Conectividad sede central'},{id:f.empty,title:'Nueva sede'}]);
 const detail=await(await a.client.request(`/api/v1/client/projects/${f.projectA}/progress`)).json();
 expect(Object.keys(detail).sort()).toEqual(['page','pageSize','projectId','publications','title','total']);expect(detail.publications).toHaveLength(1);expect(detail.total).toBe(1);
 expect(Object.keys(detail.publications[0]).sort()).toEqual(['areaLabel','documents','id','progressPercent','publishedAt','summary','title']);
 expect(detail.publications[0].documents).toEqual([{id:f.document,displayName:'Informe de avance.txt'}]);
 expect(JSON.stringify({list,detail})).not.toMatch(/private\/|cost|staff|notes|987654|Borrador|retirada|exclusivo B|projectAreaId/);
 expect((await(await a.client.request(`/api/v1/client/projects/${f.empty}/progress`)).json()).publications).toEqual([]);
});
it('blocks horizontal access, forged headers, drafts, anonymous and internal callers',async()=>{
 const {a,b,staff,app}=await setup();
 expect((await app.request('/api/v1/client/projects')).status).toBe(401);
 expect((await staff.client.request('/api/v1/client/projects')).status).toBe(403);
 expect((await a.client.request(`/api/v1/client/projects/${f.projectB}/progress`,undefined,'GET',{'X-User-Id':b.id,'X-Area-Id':crypto.randomUUID(),'X-Role':'admin'})).status).toBe(404);
 for(const id of [f.draftDocument,f.otherDocument,crypto.randomUUID()])expect((await a.client.request(`/api/v1/client/documents/${id}/content`)).status).toBe(404);
 expect((await b.client.request(`/api/v1/client/documents/${f.document}/content`)).status).toBe(404);
 expect((await a.client.request('/api/v1/client/projects?pageSize=999')).status).toBe(400);
 expect((await a.client.request('/api/v1/client/projects?userId='+b.id)).status).toBe(400);
});
it('streams a private file with a safe attachment name and never serves it as public static content',async()=>{
 const {a,app}=await setup();
 await fixture.db.update(schema.publicationDocument).set({displayName:'../../informe\r\n"<script>.txt'}).where(eq(schema.publicationDocument.id,f.document));
 const response=await a.client.request(`/api/v1/client/documents/${f.document}/content`);
 expect(response.status).toBe(200);expect(response.headers.get('content-type')).toBe('application/octet-stream');
 expect(response.headers.get('content-disposition')).toMatch(/^attachment;/);
 expect(response.headers.get('content-disposition')).not.toMatch(/\.\.|\r|\n|<script>/);
 expect(response.headers.get('cache-control')).toBe('no-store');expect(await response.text()).toBe('Informe publicado de Novatecx Systems');
 expect((await app.request('/private/'+f.document)).status).toBe(404);
});
it('rechecks publication, assignment and account status on every request using the same cookie and URL',async()=>{
 const {a}=await setup();const path=`/api/v1/client/documents/${f.document}/content`;
 const initial=await a.client.request(path);expect(initial.status).toBe(200);await initial.text();
 await fixture.db.update(schema.clientPublication).set({state:'withdrawn'}).where(eq(schema.clientPublication.id,f.published));
 expect((await a.client.request(path)).status).toBe(404);
 expect((await(await a.client.request(`/api/v1/client/projects/${f.projectA}/progress`)).json()).publications).toEqual([]);
 await fixture.db.update(schema.clientPublication).set({state:'published'}).where(eq(schema.clientPublication.id,f.published));
 await fixture.db.update(schema.clientProject).set({active:false}).where(eq(schema.clientProject.clientUserId,a.id));
 expect((await a.client.request(path)).status).toBe(404);
 expect((await(await a.client.request('/api/v1/client/projects')).json()).total).toBe(0);
 expect((await a.client.request(`/api/v1/client/projects/${f.projectA}/progress`)).status).toBe(404);
 await fixture.db.update(schema.profile).set({status:'inactive'}).where(eq(schema.profile.userId,a.id));
 expect((await a.client.request(path)).status).toBe(401);
});
it('fails closed when private storage is unconfigured',async()=>{
 const {a}=await setup(false);
 expect((await a.client.request(`/api/v1/client/documents/${f.document}/content`)).status).toBe(503);
 expect((await a.client.request(`/api/v1/client/documents/${f.otherDocument}/content`)).status).toBe(404);
});
it('rejects all portal writes without altering assignments or publication state',async()=>{
 const {a}=await setup();
 for(const path of ['/api/v1/client/projects',`/api/v1/client/projects/${f.projectA}/progress`,`/api/v1/client/documents/${f.document}/content`])for(const method of ['POST','PUT','PATCH','DELETE'])expect((await a.client.request(path,{state:'published',active:true},method)).status).toBe(404);
 const draft=await fixture.db.select().from(schema.clientPublication).where(eq(schema.clientPublication.id,f.draft));expect(draft[0]!.state).toBe('draft');
});
it('enforces client-only assignments, unique pairs, valid progress and matching project sections in PostgreSQL',async()=>{
 const {a,staff}=await setup();
 await expect(fixture.db.insert(schema.clientProject).values({clientUserId:staff.id,projectId:f.projectA,companyId:'f0000000-0000-4000-8000-000000000002'})).rejects.toThrow();
 await expect(fixture.db.insert(schema.clientProject).values({clientUserId:a.id,projectId:f.projectA,companyId:'f0000000-0000-4000-8000-000000000002'})).rejects.toThrow();
 await expect(fixture.db.update(schema.profile).set({kind:'internal'}).where(eq(schema.profile.userId,a.id))).rejects.toThrow();
 await expect(fixture.db.update(schema.clientPublication).set({progressPercent:101})).rejects.toThrow();
 const [area]=await fixture.db.insert(schema.area).values({code:'private',name:'Área no publicada'}).returning();
 const [section]=await fixture.db.insert(schema.projectArea).values({projectId:f.projectB,areaId:area!.id}).returning();
 await expect(fixture.db.update(schema.clientPublication).set({projectAreaId:section!.id}).where(eq(schema.clientPublication.id,f.published))).rejects.toThrow();
});
it('bounds published history pages and excludes drafts, withdrawn and future publications from counts',async()=>{
 const {a}=await setup();
 await fixture.db.insert(schema.clientPublication).values(Array.from({length:11},(_,i)=>({projectId:f.projectA,title:'Avance '+i,summary:'Publicado',progressPercent:i,state:'published',publishedAt:new Date(Date.now()-1000)})));
 await fixture.db.insert(schema.clientPublication).values({projectId:f.projectA,title:'Programado futuro',summary:'Aún no visible',progressPercent:80,state:'published',publishedAt:new Date(Date.now()+86400000)});
 const response=await a.client.request(`/api/v1/client/projects/${f.projectA}/progress?page=999&pageSize=10`);
 expect(response.status).toBe(200);const data=await response.json();expect(data).toMatchObject({total:12,page:2,pageSize:10});expect(data.publications).toHaveLength(2);
 expect(JSON.stringify(data)).not.toMatch(/Borrador|retirada|Programado/);
});
it('returns a sanitized unavailable response on storage failure, and rechecks withdrawals during storage opening',async()=>{
 const {a}=await setup();const path=`/api/v1/client/documents/${f.document}/content`,original=files.open;
 files.open=async()=>{throw new Error('Private path must not appear in response');};
 const failed=await a.client.request(path);expect(failed.status).toBe(503);expect(await failed.text()).not.toContain('Private path');
 files.open=async(key,signal)=>{
  const stream=await original(key,signal);await fixture.db.update(schema.clientPublication).set({state:'withdrawn'}).where(eq(schema.clientPublication.id,f.published));return stream;
 };
 expect((await a.client.request(path)).status).toBe(404);
});

it('archived linked contacts lose existing progress and download URLs and restore grants nothing',async()=>{
 const {a}=await setup();expect((await a.client.request(`/api/v1/client/projects/${f.projectA}/progress`)).status).toBe(200);expect((await a.client.request(`/api/v1/client/documents/${f.document}/content`)).status).toBe(200);
 await fixture.pool.query('UPDATE company_contact SET archived_at=now() WHERE id IN (SELECT contact_id FROM contact_client_link WHERE client_user_id=$1)',[a.id]);
 const response=await a.client.request(`/api/v1/client/documents/${f.document}/content`);expect([401,404]).toContain(response.status);
 expect((await fixture.pool.query('SELECT active FROM client_project WHERE client_user_id=$1',[a.id])).rows.every(r=>!r.active)).toBe(true);
 await fixture.pool.query('UPDATE company_contact SET archived_at=NULL WHERE id IN (SELECT contact_id FROM contact_client_link WHERE client_user_id=$1)',[a.id]);expect((await fixture.pool.query('SELECT active FROM client_project WHERE client_user_id=$1',[a.id])).rows.every(r=>!r.active)).toBe(true);
});
