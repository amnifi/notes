CREATE TABLE "doc_share" (
	"id" text PRIMARY KEY NOT NULL,
	"doc_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "doc_share_doc_user_unique" UNIQUE("doc_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "star" (
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"item_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "star_user_id_kind_item_id_pk" PRIMARY KEY("user_id","kind","item_id")
);
--> statement-breakpoint
ALTER TABLE "doc" ADD COLUMN "organization_id" text;--> statement-breakpoint
ALTER TABLE "doc" ADD COLUMN "team_access" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "doc" ADD COLUMN "link_token" text;--> statement-breakpoint
ALTER TABLE "doc" ADD COLUMN "deleted_at" timestamp;--> statement-breakpoint
ALTER TABLE "note" ADD COLUMN "deleted_at" timestamp;--> statement-breakpoint
ALTER TABLE "doc_share" ADD CONSTRAINT "doc_share_doc_id_doc_id_fk" FOREIGN KEY ("doc_id") REFERENCES "public"."doc"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doc_share" ADD CONSTRAINT "doc_share_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "star" ADD CONSTRAINT "star_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "doc_share_userId_idx" ON "doc_share" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "doc" ADD CONSTRAINT "doc_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "doc_organizationId_idx" ON "doc" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "doc_parentId_idx" ON "doc" USING btree ("parent_id");--> statement-breakpoint
ALTER TABLE "doc" ADD CONSTRAINT "doc_link_token_unique" UNIQUE("link_token");