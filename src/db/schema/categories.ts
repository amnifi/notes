import { sql } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { user } from "./auth";
import { doc } from "./docs";
import { note } from "./notes";
import { reminder } from "./reminders";

/**
 * A user's own label for notes, docs and reminders, like a category in
 * Outlook. Private to the user, so a shared doc can sit in different
 * categories for each person. Names are unique per user, ignoring case.
 */
export const category = pgTable(
  "category",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** `#rrggbb` from the same set as reminder avatars; null is neutral. */
    color: text("color"),
    /** A name from `AVATAR_ICON_NAMES`; null picks one from the name. */
    icon: text("icon"),
    position: integer("position").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("category_userId_name_idx").on(
      table.userId,
      sql`lower(${table.name})`,
    ),
  ],
);

/**
 * One item in one category. Exactly one of `noteId`, `docId` and
 * `reminderId` is set; each cascades, so a purged item leaves no row behind.
 * A repeating reminder is categorised as a whole series.
 */
export const itemCategory = pgTable(
  "item_category",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    categoryId: text("category_id")
      .notNull()
      .references(() => category.id, { onDelete: "cascade" }),
    noteId: text("note_id").references(() => note.id, { onDelete: "cascade" }),
    docId: text("doc_id").references(() => doc.id, { onDelete: "cascade" }),
    reminderId: text("reminder_id").references(() => reminder.id, {
      onDelete: "cascade",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("item_category_note_idx").on(table.categoryId, table.noteId),
    uniqueIndex("item_category_doc_idx").on(table.categoryId, table.docId),
    uniqueIndex("item_category_reminder_idx").on(
      table.categoryId,
      table.reminderId,
    ),
    index("item_category_userId_idx").on(table.userId),
  ],
);
