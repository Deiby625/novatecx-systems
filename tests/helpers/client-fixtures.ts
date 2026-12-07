import type pg from 'pg';
import {mkdtemp,writeFile,rm,open} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve,dirname,basename} from 'node:path';
import {Readable} from 'node:stream';
export const clientFixtures={
 projectA:'c0000000-0000-4000-8000-000000000001',projectB:'c0000000-0000-4000-8000-000000000002',empty:'c0000000-0000-4000-8000-000000000003',
 published:'d0000000-0000-4000-8000-000000000001',draft:'d0000000-0000-4000-8000-000000000002',withdrawn:'d0000000-0000-4000-8000-000000000003',other:'d0000000-0000-4000-8000-000000000004',
 document:'e0000000-0000-4000-8000-000000000001',draftDocument:'e0000000-0000-4000-8000-000000000002',otherDocument:'e0000000-0000-4000-8000-000000000003',
};
export async function seedClientFixtures(pool:pg.Pool,clientA:string,clientB:string){
 if(process.env.NODE_ENV!=='test')throw new Error('Test fixtures require NODE_ENV=test');
 const client=await pool.connect();try{await client.query('BEGIN');
 await client.query("INSERT INTO company(id,rut_normalized,name) VALUES('f0000000-0000-4000-8000-000000000002','333333333','Fixture Clientes')");
 await client.query("INSERT INTO area(id,code,name) VALUES('f0000000-0000-4000-8000-000000000003','fixture_client','Área de prueba cliente')");
 const f=clientFixtures;
 for(const [id,name] of [[f.projectA,'Conectividad sede central'],[f.projectB,'Proyecto exclusivo B'],[f.empty,'Nueva sede']])await client.query('INSERT INTO project(id,name,company_id) VALUES($1,$2,$3)',[id,name,'f0000000-0000-4000-8000-000000000002']);
 for(const id of [f.projectA,f.projectB,f.empty])await client.query("INSERT INTO project_area(project_id,area_id) VALUES($1,'f0000000-0000-4000-8000-000000000003')",[id]);
 for(const user of [clientA,clientB]){const contact=(await client.query("INSERT INTO company_contact(company_id,name) VALUES('f0000000-0000-4000-8000-000000000002',$1) RETURNING id",['Contacto '+user])).rows[0].id;await client.query("INSERT INTO contact_client_link(contact_id,company_id,client_user_id) VALUES($1,'f0000000-0000-4000-8000-000000000002',$2)",[contact,user]);}
 for(const [user,project] of [[clientA,f.projectA],[clientA,f.empty],[clientB,f.projectB]])await client.query('INSERT INTO client_project(client_user_id,project_id,company_id) VALUES($1,$2,$3)',[user,project,'f0000000-0000-4000-8000-000000000002']);
 for(const [id,project,state,title] of [[f.published,f.projectA,'published','Instalación completada'],[f.draft,f.projectA,'draft','Borrador confidencial'],[f.withdrawn,f.projectA,'withdrawn','Publicación retirada'],[f.other,f.projectB,'published','Avance exclusivo B']])await client.query('INSERT INTO client_publication(id,project_id,area_label,title,summary,progress_percent,state,published_at) VALUES($1,$2,$3,$4,$5,65,$6,now())',[id,project,'Redes',title,'Finalizamos la instalación y comenzamos las pruebas de conectividad.',state]);
 for(const [id,publication] of [[f.document,f.published],[f.draftDocument,f.draft],[f.otherDocument,f.other]])await client.query('INSERT INTO publication_document(id,publication_id,private_object_key,display_name) VALUES($1,$2,$3,$4)',[id,publication,'private/'+id,'Informe de avance.txt']);
 await client.query('CREATE TABLE client_private_fixture(project_id uuid, cost numeric, notes text, staff text)');
 await client.query('INSERT INTO client_private_fixture VALUES($1,987654,$2,$3)',[f.projectA,'Nota interna secreta','Personal confidencial']);
 await client.query('COMMIT');}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}
export async function privateDocumentFixture(){
 if(process.env.NODE_ENV!=='test')throw new Error('Private fixtures require NODE_ENV=test');
 const directory=await mkdtemp(join(tmpdir(),'novatecx-private-'));
 const files=new Map<string,string>();
 for(const id of [clientFixtures.document,clientFixtures.draftDocument,clientFixtures.otherDocument]){
  const path=join(directory,id+'.txt');await writeFile(path,'Informe publicado de Novatecx Systems');files.set('private/'+id,path);
 }
 return {directory,async open(key:string,signal:AbortSignal){
  const path=files.get(key);if(!path)throw new Error('Object unavailable');
  const handle=await open(path,'r');
  return Readable.toWeb(handle.createReadStream({autoClose:true,signal})) as ReadableStream<Uint8Array>;
 },async close(){await cleanupPrivateFixture(directory);}};
}
export async function cleanupPrivateFixture(directory:string){
 const target=resolve(directory);
 if(dirname(target)!==resolve(tmpdir())||!basename(target).startsWith('novatecx-private-'))throw new Error('Unexpected fixture path');
 await rm(target,{recursive:true,force:true});
}
