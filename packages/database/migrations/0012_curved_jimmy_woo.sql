-- Existing projects require an explicit company mapping before this increment.
DO $$ BEGIN IF EXISTS (SELECT 1 FROM project) THEN RAISE EXCEPTION 'US3 requires company mapping for existing projects; migration stopped'; END IF; END $$;
--> statement-breakpoint
CREATE TABLE "project_contact" (
	"project_id" uuid NOT NULL,
	"company_id" uuid NOT NULL,
	"contact_id" uuid NOT NULL,
	"project_area_id" uuid,
	CONSTRAINT "project_contact_project_id_contact_id_pk" PRIMARY KEY("project_id","contact_id")
);
--> statement-breakpoint
ALTER TABLE "global_permission" DROP CONSTRAINT "global_capability";--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "company_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "code" text;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "start_date" date;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "end_date" date;--> statement-breakpoint
ALTER TABLE "project" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "project_area" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "project_area" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_id_company" UNIQUE("id","company_id");--> statement-breakpoint
ALTER TABLE "project_contact" ADD CONSTRAINT "project_contact_project_id_company_id_project_id_company_id_fk" FOREIGN KEY ("project_id","company_id") REFERENCES "public"."project"("id","company_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_contact" ADD CONSTRAINT "project_contact_contact_id_company_id_company_contact_id_company_id_fk" FOREIGN KEY ("contact_id","company_id") REFERENCES "public"."company_contact"("id","company_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_contact" ADD CONSTRAINT "project_contact_project_area_id_project_id_project_area_id_project_id_fk" FOREIGN KEY ("project_area_id","project_id") REFERENCES "public"."project_area"("id","project_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_contact_contact" ON "project_contact" USING btree ("contact_id","project_id");--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_company_id_company_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."company"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "project_company_name" ON "project" USING btree ("company_id",lower(trim("name")));--> statement-breakpoint
CREATE UNIQUE INDEX "project_company_code" ON "project" USING btree ("company_id",lower(trim("code"))) WHERE "project"."code" is not null;--> statement-breakpoint
CREATE INDEX "project_company_status" ON "project" USING btree ("company_id","status","id");--> statement-breakpoint
ALTER TABLE "global_permission" ADD CONSTRAINT "global_capability" CHECK ("global_permission"."capability" in ('companies.read','companies.create','companies.update','companies.archive','contacts.read','contacts.create','contacts.update','contacts.archive','projects.read_global','projects.create','projects.update_global','projects.archive','projects.manage_relations'));--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_fields" CHECK (char_length(trim("project"."name")) between 1 and 160 and ("project"."code" is null or char_length(trim("project"."code")) between 1 and 60) and char_length("project"."description")<=4000 and "project"."version">0);--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_dates" CHECK ("project"."end_date">="project"."start_date");--> statement-breakpoint
ALTER TABLE "project_area" ADD CONSTRAINT "project_area_fields" CHECK (char_length("project_area"."description")<=4000 and "project_area"."version">0);
--> statement-breakpoint
CREATE FUNCTION novatecx_project_area_required() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target uuid;
BEGIN
 IF TG_TABLE_NAME='project' THEN target:=NEW.id; ELSE target:=OLD.project_id; END IF;
 IF EXISTS(SELECT 1 FROM project WHERE id=target) AND NOT EXISTS(SELECT 1 FROM project_area WHERE project_id=target) THEN
  RAISE EXCEPTION 'Project requires an area' USING ERRCODE='23514';
 END IF;
 RETURN NULL;
END $$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER project_requires_area AFTER INSERT ON project DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION novatecx_project_area_required();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER project_keeps_area AFTER DELETE OR UPDATE ON project_area DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION novatecx_project_area_required();
--> statement-breakpoint
CREATE FUNCTION novatecx_project_company_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.company_id<>OLD.company_id THEN RAISE EXCEPTION 'Project company is immutable' USING ERRCODE='23514'; END IF;
 PERFORM 1 FROM company WHERE id=NEW.company_id AND archived_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Company is not active' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' AND NEW.status='archived' AND OLD.status<>'archived' THEN UPDATE client_project SET active=false WHERE project_id=NEW.id; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER project_company_guard BEFORE INSERT OR UPDATE ON project FOR EACH ROW EXECUTE FUNCTION novatecx_project_company_guard();
--> statement-breakpoint
CREATE FUNCTION novatecx_company_project_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.archived_at IS NOT NULL AND OLD.archived_at IS NULL AND EXISTS(SELECT 1 FROM project WHERE company_id=NEW.id AND status<>'archived') THEN RAISE EXCEPTION 'Company has unarchived projects' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER company_project_guard BEFORE UPDATE ON company FOR EACH ROW EXECUTE FUNCTION novatecx_company_project_guard();
--> statement-breakpoint
INSERT INTO global_permission(capability) VALUES ('projects.read_global'),('projects.create'),('projects.update_global'),('projects.archive'),('projects.manage_relations') ON CONFLICT DO NOTHING;
--> statement-breakpoint
INSERT INTO permission(module,action) VALUES ('projects','update_area') ON CONFLICT DO NOTHING;
