DO $$ BEGIN IF EXISTS(SELECT 1 FROM client_project) THEN RAISE EXCEPTION 'US4 requires explicit contact mapping for existing client assignments'; END IF; END $$;
--> statement-breakpoint
CREATE TABLE "contact_client_link" (
	"contact_id" uuid PRIMARY KEY NOT NULL,
	"company_id" uuid NOT NULL,
	"client_user_id" text NOT NULL,
	"client_kind" text DEFAULT 'client' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contact_client_link_client_user_id_unique" UNIQUE("client_user_id"),
	CONSTRAINT "client_link_user_company" UNIQUE("client_user_id","company_id"),
	CONSTRAINT "link_client_kind" CHECK ("contact_client_link"."client_kind"='client')
);
--> statement-breakpoint
ALTER TABLE "global_permission" DROP CONSTRAINT "global_capability";--> statement-breakpoint
ALTER TABLE "client_project" ADD COLUMN "company_id" uuid NOT NULL;--> statement-breakpoint
ALTER TABLE "client_project" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "contact_client_link" ADD CONSTRAINT "contact_client_link_contact_id_company_id_company_contact_id_company_id_fk" FOREIGN KEY ("contact_id","company_id") REFERENCES "public"."company_contact"("id","company_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_client_link" ADD CONSTRAINT "contact_client_link_client_user_id_client_kind_user_profile_user_id_kind_fk" FOREIGN KEY ("client_user_id","client_kind") REFERENCES "public"."user_profile"("user_id","kind") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_project" ADD CONSTRAINT "client_project_project_id_company_id_project_id_company_id_fk" FOREIGN KEY ("project_id","company_id") REFERENCES "public"."project"("id","company_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_project" ADD CONSTRAINT "client_project_client_user_id_company_id_contact_client_link_client_user_id_company_id_fk" FOREIGN KEY ("client_user_id","company_id") REFERENCES "public"."contact_client_link"("client_user_id","company_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "global_permission" ADD CONSTRAINT "global_capability" CHECK ("global_permission"."capability" in ('companies.read','companies.create','companies.update','companies.archive','contacts.read','contacts.create','contacts.update','contacts.archive','projects.read_global','projects.create','projects.update_global','projects.archive','projects.manage_relations','clients.link','clients.invite','clients.assign'));--> statement-breakpoint
ALTER TABLE "client_project" ADD CONSTRAINT "assignment_version" CHECK ("client_project"."version">0);
--> statement-breakpoint
CREATE FUNCTION novatecx_client_link_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND (NEW.contact_id,NEW.company_id,NEW.client_user_id,NEW.client_kind) IS DISTINCT FROM (OLD.contact_id,OLD.company_id,OLD.client_user_id,OLD.client_kind) THEN RAISE EXCEPTION 'Client link is immutable' USING ERRCODE='23514'; END IF;
 PERFORM 1 FROM company c JOIN company_contact cc ON cc.company_id=c.id JOIN user_profile u ON u.user_id=NEW.client_user_id WHERE cc.id=NEW.contact_id AND c.id=NEW.company_id AND cc.archived_at IS NULL AND c.archived_at IS NULL AND u.kind='client' AND u.status IN ('active','pending') FOR UPDATE OF c,cc,u;
 IF NOT FOUND THEN RAISE EXCEPTION 'Client link parents inactive or invalid' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER client_link_guard BEFORE INSERT OR UPDATE ON contact_client_link FOR EACH ROW EXECUTE FUNCTION novatecx_client_link_guard();
--> statement-breakpoint
CREATE FUNCTION novatecx_client_assignment_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND (NEW.client_user_id,NEW.company_id,NEW.project_id) IS DISTINCT FROM (OLD.client_user_id,OLD.company_id,OLD.project_id) THEN RAISE EXCEPTION 'Assignment identity immutable' USING ERRCODE='23514'; END IF;
 IF NEW.active THEN
  PERFORM 1 FROM contact_client_link l JOIN company_contact cc ON cc.id=l.contact_id JOIN company c ON c.id=l.company_id JOIN project p ON p.company_id=c.id JOIN user_profile u ON u.user_id=l.client_user_id
  WHERE l.client_user_id=NEW.client_user_id AND l.company_id=NEW.company_id AND p.id=NEW.project_id AND cc.archived_at IS NULL AND c.archived_at IS NULL AND p.status<>'archived' AND u.status IN ('active','pending') FOR UPDATE OF c,u,cc,p;
  IF NOT FOUND THEN RAISE EXCEPTION 'Client assignment parents inactive or invalid' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER client_assignment_guard BEFORE INSERT OR UPDATE ON client_project FOR EACH ROW EXECUTE FUNCTION novatecx_client_assignment_guard();
--> statement-breakpoint
CREATE FUNCTION novatecx_contact_revoke_access() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target text;
BEGIN
 IF NEW.archived_at IS NOT NULL AND OLD.archived_at IS NULL THEN
  SELECT client_user_id INTO target FROM contact_client_link WHERE contact_id=NEW.id;
  IF target IS NOT NULL THEN
   UPDATE client_project SET active=false,version=version+1 WHERE client_user_id=target AND active;
   UPDATE invitation SET state='revoked' WHERE user_id=target AND state='pending';
   UPDATE mail_outbox SET state='failed',encrypted_payload=NULL,lease_until=NULL WHERE state IN ('pending','processing') AND invitation_id IN (SELECT id FROM invitation WHERE user_id=target AND state='revoked');
   DELETE FROM session WHERE user_id=target;
  END IF;
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER contact_revoke_access AFTER UPDATE ON company_contact FOR EACH ROW EXECUTE FUNCTION novatecx_contact_revoke_access();
--> statement-breakpoint
INSERT INTO global_permission(capability) VALUES('clients.link'),('clients.invite'),('clients.assign') ON CONFLICT DO NOTHING;

--> statement-breakpoint
CREATE OR REPLACE FUNCTION novatecx_project_company_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.company_id<>OLD.company_id THEN RAISE EXCEPTION 'Project company is immutable' USING ERRCODE='23514'; END IF;
 PERFORM 1 FROM company WHERE id=NEW.company_id AND archived_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Company is not active' USING ERRCODE='23514'; END IF;
 IF TG_OP='UPDATE' AND NEW.status='archived' AND OLD.status<>'archived' THEN UPDATE client_project SET active=false,version=version+1 WHERE project_id=NEW.id AND active; END IF;
 RETURN NEW;
END $$;
