import {z} from 'zod';
import {pagination} from './common';
const optionalText=(max:number)=>z.string().trim().max(max).nullable().optional().transform(v=>v||null);
export const contactCreate=z.strictObject({companyId:z.uuid(),name:z.string().trim().min(1).max(120),position:optionalText(120),externalArea:optionalText(120),email:optionalText(254).refine(v=>!v||z.email().safeParse(v).success,'Ingresa un correo válido.'),phone:optionalText(40)});
export const contactUpdate=contactCreate.omit({companyId:true}).partial().extend({version:z.number().int().positive()});
export const contactList=pagination.extend({companyId:z.uuid().optional(),status:z.enum(['active','archived','all']).default('active')});
export type Contact={id:string;companyId:string;companyName:string;name:string;position:string|null;externalArea:string|null;email:string|null;phone:string|null;archivedAt:string|null;version:number;createdAt:string;updatedAt:string};
export type ContactList={items:Contact[];total:number;page:number;pageSize:number};

export const contactClientInvitation=z.strictObject({version:z.number().int().positive(),projectIds:z.array(z.uuid()).min(1).max(100).refine(ids=>new Set(ids).size===ids.length)});
export const contactClientLinkInput=z.strictObject({version:z.number().int().positive(),clientUserId:z.string().min(1).max(200)});
export const contactClientAssignment=z.strictObject({version:z.number().int().positive(),active:z.boolean()});
export type ContactClientAccess={version:number;link:null|{userId:string;name:string;email:string;status:string};invitation:null|{id:string;state:string;delivery:string|null}};
export type ContactClientProjects={version:number;items:{projectId:string;name:string;status:string;active:boolean;version:number}[];total:number;page:number;pageSize:number};
