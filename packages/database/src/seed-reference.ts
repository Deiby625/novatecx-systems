import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createDatabase } from './client';
import { area,role,areaRole,permission,globalPermission,globalCapabilities } from './schema/access';
import { bootstrapGuard } from './schema/security';
const envPath=fileURLToPath(new URL('../../../.env',import.meta.url));
if(existsSync(envPath))process.loadEnvFile(envPath);
if(!process.env.MIGRATION_DATABASE_URL)throw new Error('MIGRATION_DATABASE_URL required');
const {db,pool}=createDatabase(process.env.MIGRATION_DATABASE_URL);
try{await db.transaction(async tx=>{
 await tx.insert(globalPermission).values(globalCapabilities.map(capability=>({capability}))).onConflictDoNothing();
 await tx.insert(bootstrapGuard).values({id:1}).onConflictDoNothing();
 await tx.insert(area).values([{code:'it',name:'Informática'},{code:'networks',name:'Redes'},{code:'electrical',name:'Eléctrica'},{code:'accounting',name:'Contabilidad'},{code:'hr',name:'RR. HH.'}]).onConflictDoNothing();
 await tx.insert(role).values([{code:'project_manager',scope:'operational'},{code:'supervisor',scope:'operational'},{code:'technician',scope:'operational'},{code:'accounting',scope:'department'},{code:'hr',scope:'department'}]).onConflictDoNothing();
 const areas=await tx.select().from(area), roles=await tx.select().from(role);
 for(const a of areas)for(const r of roles){
  if((['it','networks','electrical'].includes(a.code)&&r.scope==='operational')||a.code===r.code)
   await tx.insert(areaRole).values({areaId:a.id,roleId:r.id}).onConflictDoNothing();
 }
 await tx.insert(permission).values([{module:'users',action:'manage'},{module:'projects',action:'read'}]).onConflictDoNothing();
});console.log('Reference areas/roles seeded; no users or role grants created');}finally{await pool.end();}

