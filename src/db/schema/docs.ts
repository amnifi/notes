import {
  type AnyPgColumn,
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import { organization, user } from "./auth";

/** Who in a team space can open a doc, beyond people it is shared with. */
export const teamAccessLevels = ["none", "view", "edit"] as const;
export type TeamAccess = (typeof teamAccessLevels)[number];

export const shareRoles = ["view", "edit"] as const;
export type ShareRole = (typeof shareRoles)[number];

/**
 * A long, nestable page. `organizationId` null means the author's Personal
 * space; otherwise the doc lives in that team. Like a note, the body is
 * Markdown. `parentId` null means a root doc; siblings order by `position`.
 * Sharing is inherited: access granted on a doc also covers its sub-docs.
 * A folder is a doc with no body that only groups the docs inside it.
 */
export const doc = pgTable(
  "doc",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    /** The author, who always has full control. */
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "cascade",
    }),
    parentId: text("parent_id").references((): AnyPgColumn => doc.id, {
      onDelete: "cascade",
    }),
    title: text("title").default("untitled").notNull(),
    content: text("content").default("").notNull(),
    isFolder: boolean("is_folder").default(false).notNull(),
    position: integer("position").default(0).notNull(),
    fromNote: text("from_note_title"),
    teamAccess: text("team_access", { enum: teamAccessLevels })
      .default("none")
      .notNull(),
    /** Anyone holding this token can read the doc and its sub-docs. */
    linkToken: text("link_token").unique(),
    /** Set when moved to Trash; sub-docs are trashed with it. */
    deletedAt: timestamp("deleted_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("doc_userId_parentId_position_idx").on(
      table.userId,
      table.parentId,
      table.position,
    ),
    index("doc_organizationId_idx").on(table.organizationId),
    index("doc_parentId_idx").on(table.parentId),
  ],
);

/** A named person a doc (and its sub-docs) is shared with. */
export const docShare = pgTable(
  "doc_share",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    docId: text("doc_id")
      .notNull()
      .references(() => doc.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role", { enum: shareRoles }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    unique("doc_share_doc_user_unique").on(table.docId, table.userId),
    index("doc_share_userId_idx").on(table.userId),
  ],
);

/** A user's shortcut to a note or doc. */
export const star = pgTable(
  "star",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["note", "doc"] }).notNull(),
    itemId: text("item_id").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.kind, table.itemId] }),
  ],
);
