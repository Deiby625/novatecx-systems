import {randomUUID} from 'node:crypto';
import {S3PrivateDocuments} from '../../apps/api-ordenes/src/modules/publications/storage';
if(process.env.NODE_ENV!=='test'&&process.env.NODE_ENV!=='production'&&process.env.NODE_ENV!=='development')process.env.NODE_ENV='development';
process.loadEnvFile('.env');
const required=['S3_ENDPOINT','S3_REGION','S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY'] as const;
for(const name of required)if(!process.env[name])throw new Error('Missing '+name);
const storage=new S3PrivateDocuments(process.env.S3_BUCKET!,process.env.S3_ENDPOINT!,process.env.S3_REGION!,process.env.S3_ACCESS_KEY_ID!,process.env.S3_SECRET_ACCESS_KEY!);
const publicationId=randomUUID(),payload=new TextEncoder().encode('Novatecx Railway Bucket smoke test');
const saved=await storage.put(publicationId,'smoke-test.txt',payload,'text/plain');
try{
 const stream=await storage.open(saved.key,new AbortController().signal),bytes=new Uint8Array(await new Response(stream).arrayBuffer());
 if(new TextDecoder().decode(bytes)!=='Novatecx Railway Bucket smoke test')throw new Error('Bucket round-trip mismatch');
 console.log('Railway Bucket smoke test passed: upload, download and content verification.');
}finally{await storage.remove(saved.key);console.log('Synthetic smoke object removed.');}
