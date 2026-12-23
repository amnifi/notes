/** Workspace tools the user has to confirm before they run: removals, changing who can open a doc, and restoring or deleting backups. */
export const CONFIRMED_TOOLS = [
  "trash_doc",
  "trash_note",
  "delete_reminder",
  "delete_categories",
  "share_doc",
  "restore_backup",
  "delete_backups",
] as const;

/**
 * Body edits to a note or doc that isn't open. A full rewrite always waits
 * for the user's OK; in review mode every one does.
 */
export const BODY_EDIT_TOOLS = ["edit_doc", "edit_note"] as const;

/** Tools that make a new page out of what the assistant writes. */
export const CREATE_TOOLS = ["create_doc", "create_note"] as const;

/** Tools after which the app's lists (sidebar, Notes, Reminders) are out of date. */
export const WORKSPACE_WRITE_TOOLS: readonly string[] = [
  "create_doc",
  "create_note",
  "rename_doc",
  "rename_note",
  "move_doc",
  "restore_doc",
  "restore_note",
  "set_pinned",
  "promote_note",
  "copy_doc_to_team",
  ...BODY_EDIT_TOOLS,
  "create_reminder",
  "update_reminder",
  "complete_reminder",
  "categorize_items",
  "create_categories",
  "update_categories",
  // Adds a file to the user's Drive; no list in the app changes.
  "backup_now",
  ...CONFIRMED_TOOLS,
];

/** The checklist the assistant keeps while it works through a request. */
export const PLAN_TOOL = "update_plan";

/** Multiple-choice questions the user answers in the panel. */
export const ASK_TOOL = "ask_user";
