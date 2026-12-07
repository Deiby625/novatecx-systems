import {z} from 'zod';
import {pagination} from './common';
export function normalizeRut(value:string){return value.replace(/[.\s-]/g,'').toUpperCase();}
export function validRut(value:string){
 const rut=normalizeRut(value);if(!/^\d{7,8}[0-9K]$/.test(rut))return false;
 let sum=0,factor=2;for(const digit of [...rut.slice(0,-1)].reverse()){sum+=Number(digit)*factor;factor=factor===7?2:factor+1;}
 const result=11-sum%11;return rut.at(-1)===(result===11?'0':result===10?'K':String(result));
}
const optionalText=(max:number)=>z.string().trim().max(max).nullable().optional().transform(v=>v||null);
export const companyCreate=z.strictObject({name:z.string().trim().min(1).max(160),rut:z.string().max(30).refine(validRut,'Ingresa un RUT válido.').transform(normalizeRut),address:optionalText(300),phone:optionalText(40),email:optionalText(254).refine(v=>!v||z.email().safeParse(v).success,'Ingresa un correo válido.')});
export const companyUpdate=companyCreate.partial().extend({version:z.number().int().positive()});
export const companyCommand=z.strictObject({version:z.number().int().positive()});
export const companyList=pagination.extend({status:z.enum(['active','archived','all']).default('active')});
export type Company={id:string;name:string;rut:string;address:string|null;phone:string|null;email:string|null;archivedAt:string|null;version:number;createdAt:string;updatedAt:string};
export type CompanyList={items:Company[];total:number;page:number;pageSize:number};
