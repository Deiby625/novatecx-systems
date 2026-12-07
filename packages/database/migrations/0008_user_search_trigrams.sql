-- Serialize extension provisioning across isolated test schemas and migration runners.
-- Keep the extension separate from application schemas, so fixture cleanup cannot remove it.
DO $$ BEGIN
 PERFORM pg_advisory_xact_lock(736202);
 CREATE SCHEMA IF NOT EXISTS extensions;
 CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;
 IF NOT EXISTS (SELECT 1 FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace WHERE e.extname='pg_trgm' AND n.nspname='extensions') THEN
  RAISE EXCEPTION 'pg_trgm must be provisioned in schema extensions before this migration';
 END IF;
END $$;--> statement-breakpoint
CREATE INDEX "user_name_trgm" ON "user" USING gin ("name" extensions.gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "user_email_trgm" ON "user" USING gin ("email" extensions.gin_trgm_ops);
