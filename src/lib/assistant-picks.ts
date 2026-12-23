import { z } from "zod";
import { REVISE_ENABLED } from "@/lib/features";

/**
 * What the user can add to a message from the composer: notes and docs with
 * `/`, tools with `#`, and with `@` the time now or agent mode. Both ride on the user message's metadata, so a saved
 * chat still shows them and the server can act on them. Shared by the panel
 * and the chat route.
 */

/** Files one message can carry. */
export const MAX_ATTACHED_FILES = 10;

/** Tool sets the user can pick with `#`; `tools` are the assistant's names. */
export const TOOL_PICKS = [
  {
    id: "search",
    label: "Search workspace",
    description: "Find and read notes and docs",
    tools: [
      "search_workspace",
      "list_docs",
      "list_notes",
      "read_doc",
      "read_note",
      "list_pinned",
      "list_tags",
      "list_tagged",
    ],
  },
  {
    id: "create_note",
    label: "Create note",
    description: "Add a note to Notes",
    tools: ["create_note"],
  },
  {
    id: "create_doc",
    label: "Create doc",
    description: "Start a doc, optionally under another",
    tools: ["create_doc"],
  },
  {
    id: "organize",
    label: "Organize",
    description: "Rename, move, pin, and turn notes into docs",
    // set_title renames the open page; the others refuse it.
    tools: [
      "rename_doc",
      "rename_note",
      "move_doc",
      "move_targets",
      "list_docs",
      "set_title",
      "set_pinned",
      "list_pinned",
      "promote_note",
    ],
  },
  {
    id: "share",
    label: "Share",
    description: "See and change who can open a doc, or copy it to a team",
    tools: ["doc_sharing", "share_doc", "copy_doc_to_team"],
  },
  {
    id: "trash",
    label: "Trash",
    description: "Move to Trash (asks first) or restore",
    tools: [
      "trash_doc",
      "trash_note",
      "list_trash",
      "restore_doc",
      "restore_note",
    ],
  },
  {
    id: "reminders",
    label: "Revise",
    description: "Add, change and check off revisions",
    tools: [
      "create_reminder",
      "list_reminders",
      "reminder_schedule",
      "reminder_calendar",
      "update_reminder",
      "complete_reminder",
      "delete_reminder",
    ],
  },
  {
    id: "categories",
    label: "Categories",
    description: REVISE_ENABLED
      ? "Sort notes, docs and revisions into categories"
      : "Sort notes and docs into categories",
    tools: [
      "list_categories",
      "list_category_items",
      "item_categories",
      "categorize_items",
      "create_categories",
      "update_categories",
      "delete_categories",
    ],
  },
  {
    id: "backup",
    label: "Backup",
    description: "Check, take, restore or delete Google Drive backups",
    tools: ["backup_status", "backup_now", "restore_backup", "delete_backups"],
  },
  {
    id: "edit",
    label: "Edit this page",
    description: "Write into the open note or doc",
    tools: [
      "replace_selection",
      "insert_at_cursor",
      "replace_blocks",
      "insert_blocks",
      "delete_blocks",
      "set_title",
    ],
  },
  {
    id: "edit_other",
    label: "Edit other pages",
    description: "Add to or change a note or doc that isn't open",
    tools: ["edit_doc", "edit_note"],
  },
  {
    id: "web",
    label: "Web search",
    description: "Search the web and read pages",
    tools: ["web_search", "read_page"],
  },
] as const;

export type ToolPick = (typeof TOOL_PICKS)[number];

/** The picks the composer offers: none for Revise while it's hidden. */
export const SHOWN_TOOL_PICKS: readonly ToolPick[] = TOOL_PICKS.filter(
  (pick) => REVISE_ENABLED || pick.id !== "reminders",
);

/**
 * Agent mode for one message, as it is written in it: every tool is on and
 * the assistant gets more steps to see a task through on its own.
 */
export const AGENT_TOKEN = "@agent";
export type ToolPickId = ToolPick["id"];

const TOOL_PICK_IDS = TOOL_PICKS.map((pick) => pick.id) as [
  ToolPickId,
  ...ToolPickId[],
];

export const attachedFileSchema = z.object({
  kind: z.enum(["note", "doc"]),
  id: z.string().min(1).max(100),
  title: z.string().max(500),
  /** How the message names it, e.g. `/meeting-notes`. */
  token: z.string().max(200).optional(),
});

export type AttachedFile = z.infer<typeof attachedFileSchema>;

export const messageMetadataSchema = z
  .object({
    files: z.array(attachedFileSchema).max(MAX_ATTACHED_FILES).optional(),
    tools: z.array(z.enum(TOOL_PICK_IDS)).max(TOOL_PICKS.length).optional(),
    /** Sent with `@agent` in it. */
    agent: z.boolean().optional(),
  })
  .optional();

export type MessageMetadata = NonNullable<
  z.infer<typeof messageMetadataSchema>
>;

/** A message's metadata, or nothing when it isn't ours. */
export function readMetadata(metadata: unknown): MessageMetadata {
  const parsed = messageMetadataSchema.safeParse(metadata);
  return (parsed.success && parsed.data) || {};
}

/** A tool pick as it is written in a message. */
export const toolToken = (id: ToolPickId) => `#${id}`;

/** A title as a `/` token: words joined by dashes, nothing that ends a word. */
export function fileToken(title: string, taken: readonly string[] = []) {
  const slug =
    title
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^\p{L}\p{N}_-]/gu, "")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "untitled";
  let token = `/${slug}`;
  for (let n = 2; taken.includes(token); n++) token = `/${slug}-${n}`;
  return token;
}

const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A pattern for the token as its own word in a message. */
export function tokenPattern(token: string, flags = "") {
  return new RegExp(`(^|\\s)${escapeRegExp(token)}(?=$|[\\s.,;:!?)])`, flags);
}

/** Whether the message still has the token as its own word. */
export function hasToken(text: string, token: string) {
  return tokenPattern(token).test(text);
}

/** The text split into plain runs and the tokens it names, for highlighting. */
export function splitTokens(text: string, tokens: readonly string[]) {
  const parts: { text: string; token: boolean }[] = [];
  if (tokens.length === 0) return [{ text, token: false }];
  const sorted = [...tokens].sort((a, b) => b.length - a.length);
  const pattern = new RegExp(
    `(^|\\s)(${sorted.map(escapeRegExp).join("|")})(?=$|[\\s.,;:!?)])`,
    "g",
  );
  let at = 0;
  for (const match of text.matchAll(pattern)) {
    const start = (match.index ?? 0) + match[1].length;
    if (start > at) parts.push({ text: text.slice(at, start), token: false });
    parts.push({ text: match[2], token: true });
    at = start + match[2].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), token: false });
  return parts;
}
