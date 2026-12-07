CREATE TABLE "company_contact" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"name" text NOT NULL,
	"position" text,
	"external_area" text,
	"email" text,
	"phone" text,
	"archived_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contact_id_company" UNIQUE("id","company_id"),
	CONSTRAINT "contact_name_length" CHECK (char_length(trim("company_contact"."name")) between 1 and 120),
	CONSTRAINT "contact_lengths" CHECK (char_length("company_contact"."position")<=120 and char_length("company_contact"."external_area")<=120 and char_length("company_contact"."email")<=254 and char_length("company_contact"."phone")<=40),
	CONSTRAINT "contact_version" CHECK ("company_contact"."version">0)
);
--> statement-breakpoint
ALTER TABLE "global_permission" DROP CONSTRAINT "global_capability";--> statement-breakpoint
ALTER TABLE "company_contact" ADD CONSTRAINT "company_contact_company_id_company_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."company"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contact_company_name" ON "company_contact" USING btree ("company_id","name","id");--> statement-breakpoint
CREATE INDEX "contact_name_id" ON "company_contact" USING btree ("name","id");--> statement-breakpoint
CREATE INDEX "contact_created_id" ON "company_contact" USING btree ("created_at","id");--> statement-breakpoint
ALTER TABLE "global_permission" ADD CONSTRAINT "global_capability" CHECK ("global_permission"."capability" in ('companies.read','companies.create','companies.update','companies.archive','contacts.read','contacts.create','contacts.update','contacts.archive'));--> statement-breakpoint
INSERT INTO global_permission(capability) VALUES ('contacts.read'),('contacts.create'),('contacts.update'),('contacts.archive');
--> statement-breakpoint
CREATE FUNCTION guard_company_contact() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_archived timestamptz;
BEGIN
 IF TG_OP='UPDATE' AND NEW.company_id IS DISTINCT FROM OLD.company_id THEN
  RAISE EXCEPTION 'Contact company is immutable' USING ERRCODE='23514';
 END IF;
 SELECT archived_at INTO parent_archived FROM company WHERE id=NEW.company_id FOR UPDATE;
 IF parent_archived IS NOT NULL AND NEW.archived_at IS NULL THEN
  RAISE EXCEPTION 'Company is archived' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER contact_company_guard BEFORE INSERT OR UPDATE ON company_contact FOR EACH ROW EXECUTE FUNCTION guard_company_contact();
--> statement-breakpoint
CREATE FUNCTION archive_company_contacts() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.archived_at IS NOT NULL AND OLD.archived_at IS NULL THEN
  UPDATE company_contact SET archived_at=NEW.archived_at,version=version+1,updated_at=now() WHERE company_id=NEW.id AND archived_at IS NULL;
 END IF;
 RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER company_contact_archive AFTER UPDATE OF archived_at ON company FOR EACH ROW EXECUTE FUNCTION archive_company_contacts();
