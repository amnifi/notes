ALTER TABLE "note" ADD COLUMN "organization_id" text;--> statement-breakpoint
ALTER TABLE "reminder" ADD COLUMN "organization_id" text;--> statement-breakpoint
ALTER TABLE "note" ADD CONSTRAINT "note_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder" ADD CONSTRAINT "reminder_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "note_organizationId_idx" ON "note" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "reminder_organizationId_idx" ON "reminder" USING btree ("organization_id");