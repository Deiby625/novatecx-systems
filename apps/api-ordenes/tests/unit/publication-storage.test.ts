import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach,expect,it} from 'vitest';
import {LocalPrivateDocuments} from '../../src/modules/publications/storage';
const roots:string[]=[];
afterEach(async()=>{await Promise.all(roots.splice(0).map(root=>rm(root,{recursive:true,force:true})));});
it('stores private document bytes under an opaque key and streams them back',async()=>{const root=await mkdtemp(join(tmpdir(),'novatecx-docs-'));roots.push(root);const storage=new LocalPrivateDocuments(root);const saved=await storage.put('00000000-0000-0000-0000-000000000001','avance.txt',new TextEncoder().encode('contenido privado'));const stream=await storage.open(saved.key,new AbortController().signal);const bytes=await new Response(stream).arrayBuffer();expect(new TextDecoder().decode(bytes)).toBe('contenido privado');expect(saved.key).not.toContain('avance.txt');});
it('rejects path traversal keys',async()=>{const root=await mkdtemp(join(tmpdir(),'novatecx-docs-'));roots.push(root);const storage=new LocalPrivateDocuments(root);await expect(storage.open('../secret.txt',new AbortController().signal)).rejects.toThrow();});
