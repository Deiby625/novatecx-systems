import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {z} from 'zod';
import {createDatabase} from '@novatecx/database';
import {parseEnv} from '../config/env';
import {bootstrap} from './bootstrap-service';
import {AccessDenied} from '../authorization/policy';
const envPath=fileURLToPath(new URL('../../../../.env',import.meta.url));if(existsSync(envPath))process.loadEnvFile(envPath);
const input=z.object({name:z.string().trim().min(1).max(120),email:z.string().trim().toLowerCase().pipe(z.email())}).safeParse({name:process.argv[2],email:process.argv[3]});
if(!input.success){console.error('Uso: pnpm admin:bootstrap "Nombre" "correo@empresa.cl"');process.exit(1);}
const env=parseEnv(process.env);const {db,pool}=createDatabase(env.DATABASE_URL);
try{await bootstrap(db,input.data,{origin:env.APP_ORIGIN,secret:env.BETTER_AUTH_SECRET,encryptionKey:env.OUTBOX_ENCRYPTION_KEY,sendReset:async()=>{}});console.log('Invitación de administrador encolada. Revisa Mailpit local; no se muestra el token.');}
catch(error){console.error(error instanceof AccessDenied?error.code:'No se pudo crear el administrador');process.exitCode=1;}
finally{await pool.end();}
