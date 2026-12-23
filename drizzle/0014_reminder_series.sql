CREATE TABLE "reminder_occurrence" (
	"id" text PRIMARY KEY NOT NULL,
	"reminder_id" text NOT NULL,
	"user_id" text NOT NULL,
	"occurs_at" timestamp with time zone NOT NULL,
	"title" text,
	"notes" text,
	"due_at" timestamp with time zone,
	"remind" boolean,
	"remind_at" timestamp with time zone,
	"notified_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"deleted_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reminder" ADD COLUMN "repeat_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "reminder" ADD COLUMN "repeat_count" integer;--> statement-breakpoint
ALTER TABLE "reminder" ADD COLUMN "remind" boolean DEFAULT true NOT NULL;--> statement-breakpoint
UPDATE "reminder" SET "remind" = ("remind_at" IS NOT NULL) WHERE "repeat" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "reminder_occurrence" ADD CONSTRAINT "reminder_occurrence_reminder_id_reminder_id_fk" FOREIGN KEY ("reminder_id") REFERENCES "public"."reminder"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder_occurrence" ADD CONSTRAINT "reminder_occurrence_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "reminder_occurrence_reminderId_occursAt_idx" ON "reminder_occurrence" USING btree ("reminder_id","occurs_at");--> statement-breakpoint
CREATE INDEX "reminder_occurrence_remindAt_idx" ON "reminder_occurrence" USING btree ("remind_at");--> statement-breakpoint
CREATE INDEX "reminder_occurrence_userId_completedAt_idx" ON "reminder_occurrence" USING btree ("user_id","completed_at");