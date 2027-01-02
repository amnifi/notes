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

/**
 * A user's own label for notes and docs, like a category in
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
    /** Category colour in #rrggbb, or null for neutral. */
    color: text("color"),
    /** A name from `CATEGORY_ICON_NAMES`; null picks one from the name. */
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
 * Each link belongs to a note or a doc and cascades on permanent deletion.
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
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("item_category_note_idx").on(table.categoryId, table.noteId),
    uniqueIndex("item_category_doc_idx").on(table.categoryId, table.docId),
    index("item_category_userId_idx").on(table.userId),
  ],
);
