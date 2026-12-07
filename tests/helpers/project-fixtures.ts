// Synthetic resources only. No production entry point imports this file.
import type pg from 'pg';
export const projectFixtures={company:'f0000000-0000-4000-8000-000000000001',shared:'a0000000-0000-4000-8000-000000000001',hidden:'a0000000-0000-4000-8000-000000000002',networkFile:'b0000000-0000-4000-8000-000000000001',electricalFile:'b0000000-0000-4000-8000-000000000002'};
export async function seedProjectFixtures(pool:pg.Pool,network:string,electrical:string,it:string){
 if(process.env.NODE_ENV!=='test')throw new Error('Test fixtures require NODE_ENV=test');
 const client=await pool.connect();try{await client.query('BEGIN');
 await client.query("INSERT INTO company(id,rut_normalized,name) VALUES('f0000000-0000-4000-8000-000000000001','222222222','Fixture Proyectos')");
 await client.query('CREATE TABLE area_record (id uuid PRIMARY KEY, project_id uuid NOT NULL, area_id uuid NOT NULL, content text NOT NULL, FOREIGN KEY(project_id,area_id) REFERENCES project_area(project_id,area_id))');
 await client.query('INSERT INTO project(id,name,status,company_id) VALUES($1,$2,$3,$6),($4,$5,$3,$6)',[projectFixtures.shared,'Proyecto compartido','active',projectFixtures.hidden,'Proyecto reservado TI','f0000000-0000-4000-8000-000000000001']);
 for(const [project,area] of [[projectFixtures.shared,network],[projectFixtures.shared,electrical],[projectFixtures.hidden,it]])await client.query('INSERT INTO project_area(project_id,area_id) VALUES($1,$2)',[project,area]);
 for(let i=0;i<11;i++){
  const result=await client.query<{id:string}>('INSERT INTO project(name,company_id) VALUES($1,$2) RETURNING id',['Redes '+String(i+1).padStart(2,'0'),'f0000000-0000-4000-8000-000000000001']);
  await client.query('INSERT INTO project_area(project_id,area_id) VALUES($1,$2)',[result.rows[0]!.id,network]);
 }
 await client.query('INSERT INTO area_record(id,project_id,area_id,content) VALUES($1,$2,$3,$4),($5,$2,$6,$7)',[projectFixtures.networkFile,projectFixtures.shared,network,'Contenido privado Redes',projectFixtures.electricalFile,electrical,'Contenido privado Eléctrica']);
 await client.query('COMMIT');}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}
