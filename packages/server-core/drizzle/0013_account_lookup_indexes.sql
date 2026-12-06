CREATE INDEX "sessions_subject_live_idx" ON "sessions" USING btree ("subject_id","kind") WHERE "sessions"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "email_outbox_to_email_idx" ON "email_outbox" USING btree ("to_email");
