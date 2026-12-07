
ALTER TABLE "user_profile" ADD CONSTRAINT "profile_user_kind" UNIQUE("user_id","kind");--> statement-breakpoint
ALTER TABLE "project_area" ADD CONSTRAINT "project_area_id_project" UNIQUE("id","project_id");--> statement-breakpoint
CREATE TABLE "client_project" (
	"client_user_id" text NOT NULL,
	"client_kind" text DEFAULT 'client' NOT NULL,
	"project_id" uuid NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "client_project_client_user_id_project_id_pk" PRIMARY KEY("client_user_id","project_id"),
	CONSTRAINT "assignment_client_kind" CHECK ("client_project"."client_kind"='client')
);
--> statement-breakpoint
CREATE TABLE "client_publication" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"project_area_id" uuid,
	"area_label" text,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"progress_percent" integer NOT NULL,
	"state" text DEFAULT 'draft' NOT NULL,
	"published_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "publication_progress" CHECK ("client_publication"."progress_percent" between 0 and 100),
	CONSTRAINT "publication_state" CHECK ("client_publication"."state" in ('draft','published','withdrawn')),
	CONSTRAINT "publication_date" CHECK ("client_publication"."state"<>'published' or "client_publication"."published_at" is not null),
	CONSTRAINT "publication_version" CHECK ("client_publication"."version">0)
);
--> statement-breakpoint
CREATE TABLE "publication_document" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"publication_id" uuid NOT NULL,
	"private_object_key" text NOT NULL,
	"display_name" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "client_project" ADD CONSTRAINT "client_project_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_project" ADD CONSTRAINT "client_project_client_user_id_client_kind_user_profile_user_id_kind_fk" FOREIGN KEY ("client_user_id","client_kind") REFERENCES "public"."user_profile"("user_id","kind") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_publication" ADD CONSTRAINT "client_publication_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "client_publication" ADD CONSTRAINT "client_publication_project_area_id_project_id_project_area_id_project_id_fk" FOREIGN KEY ("project_area_id","project_id") REFERENCES "public"."project_area"("id","project_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "publication_document" ADD CONSTRAINT "publication_document_publication_id_client_publication_id_fk" FOREIGN KEY ("publication_id") REFERENCES "public"."client_publication"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "client_project_active" ON "client_project" USING btree ("client_user_id","active","project_id");--> statement-breakpoint
CREATE INDEX "publication_project_state_date" ON "client_publication" USING btree ("project_id","state","published_at","id");--> statement-breakpoint
CREATE INDEX "document_publication" ON "publication_document" USING btree ("publication_id","id");

