import {contactClientLink} from './contacts';
import {sql} from 'drizzle-orm';
import {pgTable,uuid,text,boolean,integer,timestamp,primaryKey,foreignKey,index,check} from 'drizzle-orm/pg-core';
import {profile} from './access';
import {project,projectArea} from './projects';

export const clientProject=pgTable('client_project',{
 clientUserId:text('client_user_id').notNull(),
 clientKind:text('client_kind').notNull().default('client'),
 projectId:uuid('project_id').notNull().references(()=>project.id,{onDelete:'restrict'}),
 companyId:uuid('company_id').notNull(),version:integer('version').notNull().default(1),
 active:boolean('active').notNull().default(true),
},t=>[primaryKey({columns:[t.clientUserId,t.projectId]}),check('assignment_version',sql`${t.version}>0`),foreignKey({columns:[t.projectId,t.companyId],foreignColumns:[project.id,project.companyId]}),foreignKey({columns:[t.clientUserId,t.companyId],foreignColumns:[contactClientLink.clientUserId,contactClientLink.companyId]}),check('assignment_client_kind',sql`${t.clientKind}='client'`),
 foreignKey({columns:[t.clientUserId,t.clientKind],foreignColumns:[profile.userId,profile.kind]}),
 index('client_project_active').on(t.clientUserId,t.active,t.projectId)]);

export const clientPublication=pgTable('client_publication',{
 id:uuid('id').primaryKey().defaultRandom(),
 projectId:uuid('project_id').notNull().references(()=>project.id,{onDelete:'restrict'}),
 projectAreaId:uuid('project_area_id'),
 // Deliberately published wording, never derived from private area metadata on reads.
 areaLabel:text('area_label'),
 title:text('title').notNull(),summary:text('summary').notNull(),
 progressPercent:integer('progress_percent').notNull(),
 state:text('state').notNull().default('draft'),
 publishedAt:timestamp('published_at',{withTimezone:true}),
 version:integer('version').notNull().default(1),
},t=>[
 foreignKey({columns:[t.projectAreaId,t.projectId],foreignColumns:[projectArea.id,projectArea.projectId]}),
 check('publication_progress',sql`${t.progressPercent} between 0 and 100`),
 check('publication_state',sql`${t.state} in ('draft','published','withdrawn')`),
 check('publication_date',sql`${t.state}<>'published' or ${t.publishedAt} is not null`),
 check('publication_version',sql`${t.version}>0`),
 index('publication_project_state_date').on(t.projectId,t.state,t.publishedAt,t.id),
]);
export const publicationDocument=pgTable('publication_document',{
 id:uuid('id').primaryKey().defaultRandom(),
 publicationId:uuid('publication_id').notNull().references(()=>clientPublication.id,{onDelete:'restrict'}),
 privateObjectKey:text('private_object_key').notNull(),displayName:text('display_name').notNull(),
},t=>[index('document_publication').on(t.publicationId,t.id)]);
