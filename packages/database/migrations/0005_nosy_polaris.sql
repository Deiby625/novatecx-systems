CREATE TABLE "project" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"status" text DEFAULT 'planned' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_status" CHECK ("project"."status" in ('planned','active','completed','archived'))
);
--> statement-breakpoint
CREATE TABLE "project_area" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"area_id" uuid NOT NULL,
	CONSTRAINT "project_area_pair" UNIQUE("project_id","area_id")
);
--> statement-breakpoint
ALTER TABLE "project_area" ADD CONSTRAINT "project_area_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_area" ADD CONSTRAINT "project_area_area_id_area_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."area"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_name_id" ON "project" USING btree ("name","id");--> statement-breakpoint
CREATE INDEX "project_created_id" ON "project" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "project_area_area_project" ON "project_area" USING btree ("area_id","project_id");