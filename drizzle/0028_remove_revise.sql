-- Keep every category and every link to a note or doc.
DELETE FROM "item_category"
WHERE "reminder_id" IS NOT NULL AND "note_id" IS NULL AND "doc_id" IS NULL;
--> statement-breakpoint
ALTER TABLE "item_category" DROP COLUMN "reminder_id";
--> statement-breakpoint
DROP TABLE "reminder_occurrence";
--> statement-breakpoint
DROP TABLE "reminder_settings";
--> statement-breakpoint
DROP TABLE "reminder";
