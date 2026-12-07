import {profile} from './access';
import {sql} from 'drizzle-orm';
import {pgTable,uuid,text,integer,timestamp,check,index,unique,foreignKey} from 'drizzle-orm/pg-core';
import {company} from './companies';
export const companyContact=pgTable('company_contact',{
 id:uuid('id').primaryKey().defaultRandom(),companyId:uuid('company_id').notNull().references(()=>company.id,{onDelete:'restrict'}),name:text('name').notNull(),position:text('position'),externalArea:text('external_area'),email:text('email'),phone:text('phone'),archivedAt:timestamp('archived_at',{withTimezone:true}),version:integer('version').notNull().default(1),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[index('contact_name_trgm').using('gin',sql`${t.name} extensions.gin_trgm_ops`),index('contact_email_trgm').using('gin',sql`${t.email} extensions.gin_trgm_ops`),unique('contact_id_company').on(t.id,t.companyId),check('contact_name_length',sql`char_length(trim(${t.name})) between 1 and 120`),check('contact_lengths',sql`char_length(${t.position})<=120 and char_length(${t.externalArea})<=120 and char_length(${t.email})<=254 and char_length(${t.phone})<=40`),check('contact_version',sql`${t.version}>0`),index('contact_company_name').on(t.companyId,t.name,t.id),index('contact_name_id').on(t.name,t.id),index('contact_created_id').on(t.createdAt,t.id)]);

export const contactClientLink=pgTable('contact_client_link',{
 contactId:uuid('contact_id').primaryKey(),companyId:uuid('company_id').notNull(),clientUserId:text('client_user_id').notNull().unique(),clientKind:text('client_kind').notNull().default('client'),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[unique('client_link_user_company').on(t.clientUserId,t.companyId),check('link_client_kind',sql`${t.clientKind}='client'`),foreignKey({columns:[t.contactId,t.companyId],foreignColumns:[companyContact.id,companyContact.companyId]}),foreignKey({columns:[t.clientUserId,t.clientKind],foreignColumns:[profile.userId,profile.kind]})]);
