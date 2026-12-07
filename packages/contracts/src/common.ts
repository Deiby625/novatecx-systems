import { z } from 'zod';
export const pagination = z.strictObject({
 page:z.coerce.number().int().min(1).default(1),
 pageSize:z.coerce.number().refine(value=>[10,25,50,100].includes(value)).default(25),
 q:z.string().trim().max(100).default(''),
 sort:z.enum(['name','createdAt']).default('name'), direction:z.enum(['asc','desc']).default('asc'),
});
export const profileUpdate = z.strictObject({name:z.string().trim().min(1).max(120),version:z.number().int().positive()});
export type ApiError = {error:{code:string;message:string;requestId:string;fieldErrors?:Record<string,string[]>}};
