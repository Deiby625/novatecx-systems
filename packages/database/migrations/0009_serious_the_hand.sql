CREATE TABLE "global_permission" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"capability" text NOT NULL,
	CONSTRAINT "global_permission_capability_unique" UNIQUE("capability"),
	CONSTRAINT "global_capability" CHECK ("global_permission"."capability" in ('companies.read','companies.create','companies.update','companies.archive'))
);
--> statement-breakpoint
CREATE TABLE "user_global_permission" (
	"user_id" text NOT NULL,
	"user_kind" text DEFAULT 'internal' NOT NULL,
	"permission_id" uuid NOT NULL,
	CONSTRAINT "user_global_permission_user_id_permission_id_pk" PRIMARY KEY("user_id","permission_id"),
	CONSTRAINT "global_internal_only" CHECK ("user_global_permission"."user_kind"='internal')
);
--> statement-breakpoint
CREATE TABLE "company" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"rut_normalized" text NOT NULL,
	"address" text,
	"phone" text,
	"email" text,
	"archived_at" timestamp with time zone,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "company_rut_normalized_unique" UNIQUE("rut_normalized"),
	CONSTRAINT "company_name_length" CHECK (char_length(trim("company"."name")) between 1 and 160),
	CONSTRAINT "company_rut_format" CHECK ("company"."rut_normalized" ~ '^[0-9]{7,8}[0-9K]$'),
	CONSTRAINT "company_field_lengths" CHECK (char_length("company"."address")<=300 and char_length("company"."phone")<=40 and char_length("company"."email")<=254),
	CONSTRAINT "company_version" CHECK ("company"."version">0)
);
--> statement-breakpoint
ALTER TABLE "user_global_permission" ADD CONSTRAINT "user_global_permission_permission_id_global_permission_id_fk" FOREIGN KEY ("permission_id") REFERENCES "public"."global_permission"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_global_permission" ADD CONSTRAINT "user_global_permission_user_id_user_kind_user_profile_user_id_kind_fk" FOREIGN KEY ("user_id","user_kind") REFERENCES "public"."user_profile"("user_id","kind") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "company_name_id" ON "company" USING btree ("name","id");--> statement-breakpoint
CREATE INDEX "company_created_id" ON "company" USING btree ("created_at","id");
--> statement-breakpoint
INSERT INTO global_permission(capability) VALUES ('companies.read'),('companies.create'),('companies.update'),('companies.archive');
