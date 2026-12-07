export interface PrivateDocuments {open(key:string,signal:AbortSignal):Promise<ReadableStream<Uint8Array>>}
import {AccessDenied,type AccessContext} from '../../authorization/policy';
import type {Database} from '../../../../../packages/database/src/client';
import {getClientDocument} from './repository';
export function safeDownloadName(value:string){
 return value.normalize('NFKC').replace(/[\p{Cc}\p{Cf}<>:"/\\|?*]/gu,'_').replace(/\.{2,}/g,'_').replace(/^[. ]+|[. ]+$/g,'').slice(0,120)||'documento';
}
export async function downloadDocument(db:Database,context:AccessContext,id:string,signal:AbortSignal,storage?:PrivateDocuments){
 const document=await getClientDocument(db,context,id);
 if(!storage)throw new AccessDenied(503,'DOCUMENT_STORAGE_UNAVAILABLE');
 let body:ReadableStream<Uint8Array>;
 try{body=await storage.open(document.key,signal);}catch{throw new AccessDenied(503,'DOCUMENT_UNAVAILABLE');}
 // Storage may take time to respond. Revalidate before starting delivery as well.
 try{await getClientDocument(db,context,id);}catch(error){await body.cancel();throw error;}
 const name=safeDownloadName(document.name),ascii=name.replace(/[^\x20-\x7e]/g,'_');
 const encoded=encodeURIComponent(name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
 return new Response(body,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':`attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
