import { z } from 'zod';
import { pagination } from './common';
export const userList = pagination.extend({status:z.enum(['pending','active','inactive']).optional(), areaId:z.uuid().optional(), role:z.string().min(1).max(50).optional()});
const memberships = z.array(z.strictObject({areaId:z.uuid(),roleCode:z.enum(['project_manager','supervisor','technician','accounting','hr'])})).max(50).refine(items=>new Set(items.map(item=>item.areaId)).size===items.length,'Duplicate area');
export const invitationInput = z.strictObject({
 name:z.string().trim().min(1).max(120),email:z.string().trim().toLowerCase().pipe(z.email()),
 kind:z.enum(['internal','client']),globalRole:z.enum(['admin','none']),memberships,
}).refine(value=>value.kind!=='client'||(value.globalRole==='none'&&value.memberships.length===0),'Client cannot have internal access');
export const accessUpdate = z.strictObject({version:z.number().int().positive(),globalRole:z.enum(['admin','none']),memberships});
export const statusUpdate = z.strictObject({version:z.number().int().positive(),status:z.enum(['active','inactive'])});
export const globalGrantsUpdate=z.strictObject({version:z.number().int().positive(),permissionIds:z.array(z.uuid()).max(100).refine(ids=>new Set(ids).size===ids.length)});
