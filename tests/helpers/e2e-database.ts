import {existsSync,readFileSync} from 'node:fs';
import pg from 'pg';
import {assertTestDatabase} from './database';
export function e2eDatabase(){
 if(existsSync('.env'))process.loadEnvFile('.env');
 const {namespace}=JSON.parse(readFileSync('.e2e-schema.json','utf8')) as {namespace:string};
 if(!/^fixture_[a-f0-9]{32}$/.test(namespace))throw new Error('Invalid isolated schema');
 return new pg.Pool({connectionString:assertTestDatabase({...process.env,NODE_ENV:'test'}),max:1,options:'-c search_path='+namespace,statement_timeout:5000});
}
