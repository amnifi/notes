import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { organization, user } from "./auth";

/**
 * A note's body is stored as Markdown, the same text a copy puts on the
 * clipboard. `organizationId` is the space it was written in (null for
 * Personal); notes stay private to their author in a team space too.
 */
export const note = pgTable(
  "note",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "cascade",
    }),
    title: text("title").default("untitled").notNull(),
    content: text("content").default("").notNull(),
    /** Set when moved to Trash; null while live. */
    deletedAt: timestamp("deleted_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("note_userId_updatedAt_idx").on(table.userId, table.updatedAt),
    index("note_organizationId_idx").on(table.organizationId),
  ],
);
