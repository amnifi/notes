CREATE TABLE "backup_run" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"trigger" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"file_id" text,
	"file_name" text,
	"size" integer,
	"counts" jsonb,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "backup_settings" (
	"user_id" text PRIMARY KEY NOT NULL,
	"google_email" text,
	"refresh_token" text,
	"folder_id" text,
	"frequency" text DEFAULT 'off' NOT NULL,
	"keep" integer DEFAULT 14 NOT NULL,
	"connected_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "backup_run" ADD CONSTRAINT "backup_run_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "backup_settings" ADD CONSTRAINT "backup_settings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "backup_run_userId_createdAt_idx" ON "backup_run" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "backup_run_createdAt_idx" ON "backup_run" USING btree ("created_at");