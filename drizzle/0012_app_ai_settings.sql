ALTER TABLE "app_settings" ADD COLUMN "ai_settings" jsonb;--> statement-breakpoint
ALTER TABLE "app_settings" ADD COLUMN "ai_shared" boolean DEFAULT false NOT NULL;