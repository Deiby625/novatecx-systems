import {sql} from 'drizzle-orm';
import {pgTable,uuid,text,integer,timestamp,check,index} from 'drizzle-orm/pg-core';
export const company=pgTable('company',{
 id:uuid('id').primaryKey().defaultRandom(),name:text('name').notNull(),rut:text('rut_normalized').notNull().unique(),
 address:text('address'),phone:text('phone'),email:text('email'),archivedAt:timestamp('archived_at',{withTimezone:true}),
 version:integer('version').notNull().default(1),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[index('company_name_trgm').using('gin',sql`${t.name} extensions.gin_trgm_ops`),index('company_rut_trgm').using('gin',sql`${t.rut} extensions.gin_trgm_ops`),check('company_name_length',sql`char_length(trim(${t.name})) between 1 and 160`),check('company_rut_format',sql`${t.rut} ~ '^[0-9]{7,8}[0-9K]$'`),check('company_field_lengths',sql`char_length(${t.address})<=300 and char_length(${t.phone})<=40 and char_length(${t.email})<=254`),check('company_rut_valid',sql`novatecx_valid_rut(${t.rut})`),check('company_version',sql`${t.version}>0`),index('company_name_id').on(t.name,t.id),index('company_created_id').on(t.createdAt,t.id)]);

