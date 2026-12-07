CREATE INDEX "company_name_trgm" ON "company" USING gin ("name" extensions.gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "company_rut_trgm" ON "company" USING gin ("rut_normalized" extensions.gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "contact_name_trgm" ON "company_contact" USING gin ("name" extensions.gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "contact_email_trgm" ON "company_contact" USING gin ("email" extensions.gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "project_name_trgm" ON "project" USING gin ("name" extensions.gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "project_code_trgm" ON "project" USING gin ("code" extensions.gin_trgm_ops);