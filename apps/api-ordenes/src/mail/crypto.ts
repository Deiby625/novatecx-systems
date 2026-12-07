import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
export function encryptMessage(value:unknown,keyHex:string){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',Buffer.from(keyHex,'hex'),iv);
 const encrypted=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);
 return [iv,cipher.getAuthTag(),encrypted].map(value=>value.toString('base64url')).join('.');
}
export function decryptMessage(value:string,keyHex:string):unknown{
 const [iv,tag,payload]=value.split('.');
 if(!iv||!tag||!payload)throw new Error('Invalid encrypted message');
 const cipher=createDecipheriv('aes-256-gcm',Buffer.from(keyHex,'hex'),Buffer.from(iv,'base64url'));
 cipher.setAuthTag(Buffer.from(tag,'base64url'));
 return JSON.parse(Buffer.concat([cipher.update(Buffer.from(payload,'base64url')),cipher.final()]).toString('utf8'));
}
