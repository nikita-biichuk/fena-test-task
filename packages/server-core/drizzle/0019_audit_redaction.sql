ALTER TABLE "audit_logs" ADD COLUMN "redacted_at" timestamp with time zone;--> statement-breakpoint
-- The log stays append only, with one narrow exception for an account deletion: inside the
-- transaction that sets `app.audit_redaction`, an UPDATE may stamp `redacted_at` (once) and change
-- nothing but the customer's name, email and suspension reason inside `metadata.changes`. Any other
-- change, every DELETE and every TRUNCATE is still refused.
CREATE OR REPLACE FUNCTION audit_logs_reject_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND current_setting('app.audit_redaction', true) = 'on'
     AND OLD.redacted_at IS NULL
     AND NEW.redacted_at IS NOT NULL
     AND (to_jsonb(NEW) - 'metadata' - 'redacted_at') = (to_jsonb(OLD) - 'metadata' - 'redacted_at')
     AND (NEW.metadata #- '{changes,name}' #- '{changes,email}' #- '{changes,suspensionReason}')
       = (OLD.metadata #- '{changes,name}' #- '{changes,email}' #- '{changes,suspensionReason}')
  THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'audit_logs is append only: % is not allowed', TG_OP
    USING ERRCODE = 'integrity_constraint_violation';
END;
$$;
