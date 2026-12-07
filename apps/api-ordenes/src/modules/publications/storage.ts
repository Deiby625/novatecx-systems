import {createReadStream} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
import {Readable} from 'node:stream';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import type {PrivateDocuments} from '../client-projects/download';
import {DeleteObjectCommand,GetObjectCommand,PutObjectCommand,S3Client} from '@aws-sdk/client-s3';

export interface PrivateDocumentStorage extends PrivateDocuments{put(publicationId:string,filename:string,data:Uint8Array,contentType?:string):Promise<{key:string;displayName:string}>;remove(key:string):Promise<void>}

export class LocalPrivateDocuments implements PrivateDocumentStorage{
 private readonly root:string;
 constructor(root:string){this.root=resolve(root);}
 private inside(target:string){const prefix=this.root.endsWith(process.platform==='win32'?'\\':'/')?this.root:this.root+(process.platform==='win32'?'\\':'/');return target===this.root||target.startsWith(prefix);}
 async put(publicationId:string,filename:string,data:Uint8Array){const key=join('publications',publicationId,randomUUID());const target=resolve(this.root,key);if(!this.inside(target))throw new Error('Invalid storage path');await mkdir(join(this.root,'publications',publicationId),{recursive:true});await writeFile(target,data,{flag:'wx'});return {key,displayName:filename};}
 async remove(key:string){const target=resolve(this.root,key);if(!this.inside(target))throw new Error('Invalid storage key');const {rm}=await import('node:fs/promises');await rm(target,{force:true});}
 async open(key:string,signal:AbortSignal){const target=resolve(this.root,key);if(!this.inside(target))throw new Error('Invalid storage key');if(signal.aborted)throw new Error('Aborted');return Readable.toWeb(createReadStream(target,{signal})) as ReadableStream<Uint8Array>;}
}

export class S3PrivateDocuments implements PrivateDocumentStorage{
 private readonly client:S3Client;
 constructor(private readonly bucket:string,endpoint:string,region:string,accessKeyId:string,secretAccessKey:string){this.client=new S3Client({endpoint,region,forcePathStyle:false,credentials:{accessKeyId,secretAccessKey}});}
 async put(publicationId:string,filename:string,data:Uint8Array,contentType='application/octet-stream'){const key=join('publications',publicationId,randomUUID()).replaceAll('\\','/');await this.client.send(new PutObjectCommand({Bucket:this.bucket,Key:key,Body:data,ContentType:contentType}));return {key,displayName:filename};}
 async open(key:string,signal:AbortSignal){const response=await this.client.send(new GetObjectCommand({Bucket:this.bucket,Key:key}),{abortSignal:signal});if(!response.Body)throw new Error('Empty object');return response.Body.transformToWebStream() as ReadableStream<Uint8Array>;}
 async remove(key:string){await this.client.send(new DeleteObjectCommand({Bucket:this.bucket,Key:key}));}
}

export function createPrivateDocuments(config:{root:string;s3?:{bucket:string;endpoint:string;region:string;accessKeyId:string;secretAccessKey:string}|undefined}):PrivateDocumentStorage{return config.s3?new S3PrivateDocuments(config.s3.bucket,config.s3.endpoint,config.s3.region,config.s3.accessKeyId,config.s3.secretAccessKey):new LocalPrivateDocuments(config.root);}
