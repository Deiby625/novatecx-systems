CREATE FUNCTION novatecx_valid_rut(value text) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE STRICT AS $$
DECLARE total integer := 0; factor integer := 2; position integer; digit integer;
BEGIN
 IF value !~ '^[0-9]{7,8}[0-9K]$' THEN RETURN false; END IF;
 FOR position IN REVERSE length(value)-1..1 LOOP
  total := total + substring(value,position,1)::integer * factor;
  factor := CASE WHEN factor=7 THEN 2 ELSE factor+1 END;
 END LOOP;
 digit := 11 - total % 11;
 RETURN right(value,1) = CASE WHEN digit=11 THEN '0' WHEN digit=10 THEN 'K' ELSE digit::text END;
END;
$$;
--> statement-breakpoint
ALTER TABLE "company" ADD CONSTRAINT "company_rut_valid" CHECK (novatecx_valid_rut("company"."rut_normalized"));
