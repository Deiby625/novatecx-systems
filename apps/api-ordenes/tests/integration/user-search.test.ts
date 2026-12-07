import {it,expect} from 'vitest';
import {isolatedDatabase} from '../helpers/isolated-database';
import {listUsers} from '../../src/modules/users/service';
import {mkdirSync,writeFileSync} from 'node:fs';

it('uses both trigram indexes for selective substring search with stable pagination',async()=>{
 const fixture=await isolatedDatabase();
 try{
  await fixture.pool.query(`INSERT INTO "user"(id,name,email) SELECT 'search-'||n,
   CASE WHEN n=100 THEN 'Equipo Needle' ELSE 'Persona '||md5(n::text) END,
   CASE WHEN n=200 THEN 'needle@example.test' ELSE n||'@example.test' END FROM generate_series(1,10000) n`);
  await fixture.pool.query(`INSERT INTO user_profile(user_id,status) SELECT id,'active' FROM "user"`);
  // Flush GIN's pending list after the synthetic bulk load, as normal autovacuum does.
  await fixture.pool.query('VACUUM (ANALYZE) "user"');await fixture.pool.query('ANALYZE user_profile');
  const query={page:1,pageSize:10 as const,q:'NeEdLe',sort:'name' as const,direction:'asc' as const};
  const result=await listUsers(fixture.db,query);expect(result.total).toBe(2);expect(result.items).toHaveLength(2);
  expect(await listUsers(fixture.db,{...query,page:999})).toEqual(result);
  expect((await listUsers(fixture.db,{...query,q:'%'})).total).toBe(0);
  const plan=await fixture.pool.query(`EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT id FROM "user" WHERE name ILIKE '%needle%' OR email ILIKE '%needle%'`);
  const explain=JSON.stringify(plan.rows[0]);
  expect(explain).toContain('user_name_trgm');expect(explain).toContain('user_email_trgm');
  const client=await fixture.pool.connect();let baseline;
  try{
   await client.query('BEGIN');
   await client.query('DROP INDEX user_name_trgm, user_email_trgm');
   baseline=await client.query(`EXPLAIN (ANALYZE,BUFFERS,FORMAT JSON) SELECT id FROM "user" WHERE name ILIKE '%needle%' OR email ILIKE '%needle%'`);
  }finally{await client.query('ROLLBACK');client.release();}
  mkdirSync('test-results',{recursive:true});
  writeFileSync('test-results/user-search-plan.json',JSON.stringify({rows:10000,total:result.total,maintenance:'VACUUM ANALYZE after synthetic bulk insert',baseline:baseline.rows[0]['QUERY PLAN'],indexed:plan.rows[0]['QUERY PLAN']},null,2));
 }finally{await fixture.close();}
});
