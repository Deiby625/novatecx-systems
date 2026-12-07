import {z} from 'zod';
import {pagination} from './common';

const textField=(max:number)=>z.string().trim().min(1).max(max);
export const publicationCreate=z.strictObject({
  projectId:z.uuid(), projectAreaId:z.uuid().nullable().optional(), areaLabel:z.string().trim().max(120).nullable().optional(),
  title:textField(160), summary:textField(4000), progressPercent:z.number().int().min(0).max(100),
  documentIds:z.array(z.uuid()).max(20).default([]),
});
export const publicationUpdate=publicationCreate.partial().extend({version:z.number().int().positive()});
export const publicationState=z.enum(['draft','published','withdrawn']);
export const publicationTransition=z.strictObject({version:z.number().int().positive(),state:publicationState});
export const publicationQuery=pagination.extend({projectId:z.uuid().optional(),state:publicationState.or(z.literal('all')).default('all')});
export type PublicationSummary={id:string;projectId:string;projectAreaId:string|null;areaLabel:string|null;title:string;summary:string;progressPercent:number;state:z.infer<typeof publicationState>;publishedAt:string|null;version:number;documents:{id:string;displayName:string}[]};
export type PublicationList={items:PublicationSummary[];total:number;page:number;pageSize:number};
