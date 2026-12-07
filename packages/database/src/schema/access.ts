import { sql } from 'drizzle-orm';
import { pgTable, text, uuid, boolean, integer, timestamp, primaryKey, foreignKey, unique, check, index } from 'drizzle-orm/pg-core';
import { user } from './auth';

export const profile = pgTable('user_profile', {
  userId: text('user_id').primaryKey().references(() => user.id, { onDelete: 'restrict' }),
  kind: text('kind').notNull().default('internal'),
  status: text('status').notNull().default('pending'),
  globalRole: text('global_role').notNull().default('none'),
  authorizationVersion: integer('authorization_version').notNull().default(1),
  version: integer('version').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  check('profile_kind', sql`${t.kind} in ('internal','client')`),
  check('profile_status', sql`${t.status} in ('pending','active','inactive')`),
  check('profile_role', sql`${t.globalRole} in ('admin','none')`),
  check('client_not_admin', sql`${t.kind} <> 'client' OR ${t.globalRole} = 'none'`),
  check('profile_versions_positive', sql`${t.version} > 0 AND ${t.authorizationVersion} > 0`),
  unique('profile_user_kind').on(t.userId,t.kind),
]);
export const area = pgTable('area', { id: uuid('id').primaryKey().defaultRandom(), code: text('code').notNull().unique(), name: text('name').notNull(), active: boolean('active').notNull().default(true) });
export const role = pgTable('role', { id: uuid('id').primaryKey().defaultRandom(), code: text('code').notNull().unique(), scope: text('scope').notNull(), version: integer('version').notNull().default(1) }, t => [check('role_scope', sql`${t.scope} in ('operational','department')`)]);
export const areaRole = pgTable('area_role', {
  areaId: uuid('area_id').notNull().references(() => area.id, { onDelete: 'restrict' }),
  roleId: uuid('role_id').notNull().references(() => role.id, { onDelete: 'restrict' }),
}, t => [primaryKey({ columns: [t.areaId,t.roleId] })]);
export const membership = pgTable('membership', {
  userId: text('user_id').notNull().references(() => profile.userId, { onDelete: 'restrict' }),
  areaId: uuid('area_id').notNull(), roleId: uuid('role_id').notNull(),
  active: boolean('active').notNull().default(true),
}, t => [
  primaryKey({ columns: [t.userId,t.areaId] }),
  foreignKey({ columns: [t.areaId,t.roleId], foreignColumns: [areaRole.areaId,areaRole.roleId] }),
  index('membership_area_role').on(t.areaId,t.roleId,t.userId),
]);
export const permission = pgTable('permission', { id: uuid('id').primaryKey().defaultRandom(), module: text('module').notNull(), action: text('action').notNull() }, t => [unique('permission_capability').on(t.module,t.action)]);
export const rolePermission = pgTable('role_permission', {
  roleId: uuid('role_id').notNull().references(() => role.id, { onDelete: 'restrict' }),
  permissionId: uuid('permission_id').notNull().references(() => permission.id, { onDelete: 'restrict' }),
}, t => [primaryKey({ columns: [t.roleId,t.permissionId] })]);

export const globalCapabilities=['companies.read','companies.create','companies.update','companies.archive','contacts.read','contacts.create','contacts.update','contacts.archive','projects.read_global','projects.create','projects.update_global','projects.archive','projects.manage_relations','clients.link','clients.invite','clients.assign'] as const;
export const globalPermission=pgTable('global_permission',{
 id:uuid('id').primaryKey().defaultRandom(),capability:text('capability').notNull().unique(),
},t=>[check('global_capability',sql`${t.capability} in ('companies.read','companies.create','companies.update','companies.archive','contacts.read','contacts.create','contacts.update','contacts.archive','projects.read_global','projects.create','projects.update_global','projects.archive','projects.manage_relations','clients.link','clients.invite','clients.assign')`)]);
export const userGlobalPermission=pgTable('user_global_permission',{
 userId:text('user_id').notNull(),userKind:text('user_kind').notNull().default('internal'),permissionId:uuid('permission_id').notNull().references(()=>globalPermission.id,{onDelete:'restrict'}),
},t=>[primaryKey({columns:[t.userId,t.permissionId]}),check('global_internal_only',sql`${t.userKind}='internal'`),foreignKey({columns:[t.userId,t.userKind],foreignColumns:[profile.userId,profile.kind]})]);


