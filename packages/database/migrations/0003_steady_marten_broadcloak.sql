CREATE UNIQUE INDEX "user_email_lower_unique" ON "user" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "user_name_id" ON "user" USING btree ("name","id");--> statement-breakpoint
CREATE INDEX "user_created_id" ON "user" USING btree ("created_at","id");