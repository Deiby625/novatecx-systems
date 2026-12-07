import type pg from 'pg';
export async function seedBusinessLoad(pool:pg.Pool){
 if(process.env.NODE_ENV!=='test')throw new Error('Synthetic test only');
 const companies=Array.from({length:10000},(_,i)=>{const base=String(10000000+i);let sum=0,m=2;for(const d of [...base].reverse()){sum+=Number(d)*m;m=m===7?2:m+1;}const check=11-sum%11;return {name:'Empresa carga '+String(i+1).padStart(5,'0'),rut:base+(check===11?'0':check===10?'K':check)};});
 const client=await pool.connect();try{await client.query('BEGIN');await client.query("SET LOCAL statement_timeout='120s'");
 await client.query("INSERT INTO company(name,rut_normalized) SELECT name,rut FROM jsonb_to_recordset($1::jsonb) AS x(name text,rut text)",[JSON.stringify(companies)]);
 await client.query("INSERT INTO company_contact(company_id,name,email,external_area) SELECT c.id,'Contacto carga '||lpad((row_number() OVER())::text,5,'0'),'contacto'||row_number() OVER()||'@example.test',CASE n WHEN 1 THEN 'Redes' WHEN 2 THEN 'Electricidad' ELSE 'Informática' END FROM company c CROSS JOIN generate_series(1,3) n");
 await client.query("INSERT INTO area(code,name) VALUES('load_network','Redes carga'),('load_electric','Eléctrica carga')");
 await client.query("INSERT INTO project(company_id,name,code) SELECT c.id,'Proyecto carga '||lpad((row_number() OVER())::text,5,'0'),'CARGA-'||row_number() OVER() FROM company c CROSS JOIN generate_series(1,2) n");
 await client.query("INSERT INTO project_area(project_id,area_id) SELECT p.id,a.id FROM project p CROSS JOIN area a");
 await client.query('COMMIT');for(const table of ['company','company_contact','project','project_area'])await client.query('VACUUM ANALYZE '+table);
 }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
}
