import { z } from "zod";

/**
 * What the assistant sees of the page with each message: where the user is
 * and, when a note or doc is open, its content as numbered top-level blocks,
 * the cursor and the selection. Built in the browser from the live editor
 * (`components/assistant/editor-snapshot`), checked here on the server.
 */

const TEXT_MAX = 200_000;

export const editorSnapshotSchema = z.object({
  kind: z.enum(["note", "doc"]),
  id: z.string().min(1).max(100),
  title: z.string().max(500),
  canEdit: z.boolean(),
  /** Top-level blocks in order; a block's number is its index. */
  blocks: z
    .array(
      z.object({
        type: z.string().max(50),
        markdown: z.string().max(TEXT_MAX),
      }),
    )
    .max(5000),
  /** Some far-off blocks were cut to their first line to keep this small. */
  truncated: z.boolean(),
  cursor: z
    .object({
      block: z.number().int().min(0),
      /** Text of the block on either side of the cursor. */
      before: z.string().max(2000),
      after: z.string().max(2000),
    })
    .nullable(),
  selection: z
    .object({
      fromBlock: z.number().int().min(0),
      toBlock: z.number().int().min(0),
      markdown: z.string().max(TEXT_MAX),
    })
    .nullable(),
});

export type EditorSnapshot = z.infer<typeof editorSnapshotSchema>;

export const assistantContextSchema = z.object({
  /** The app route the user is on, e.g. `/app/docs/abc`. */
  path: z.string().max(500),
  editor: editorSnapshotSchema.nullable(),
  /** The browser's IANA time zone, e.g. `Asia/Kolkata`. */
  timeZone: z.string().max(100).optional(),
  /** Whether the user reads times as 5:30 pm rather than 17:30. */
  hour12: z.boolean().optional(),
});

export type AssistantContext = z.infer<typeof assistantContextSchema>;

/** `zone` if the runtime knows it, else UTC. */
export function validTimeZone(zone: string | undefined) {
  if (!zone) return "UTC";
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return zone;
  } catch {
    return "UTC";
  }
}

/** "Sunday, 25 October 2026 at 23:40 (Asia/Kolkata, GMT+05:30)". */
export function describeNow(
  timeZone: string,
  hour12 = false,
  now = new Date(),
) {
  const local = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    dateStyle: "full",
    timeStyle: "short",
    hourCycle: hour12 ? "h12" : "h23",
  }).format(now);
  const offset =
    new Intl.DateTimeFormat("en", { timeZone, timeZoneName: "longOffset" })
      .formatToParts(now)
      .find((part) => part.type === "timeZoneName")?.value ?? "GMT";
  return `${local} (${timeZone}, ${offset === "GMT" ? "GMT+00:00" : offset})`;
}

/** The context as plain text for the model's instructions. */
export function describeContext(context: AssistantContext): string {
  const lines = [
    `The user is on ${context.path}.`,
    `It is now ${describeNow(validTimeZone(context.timeZone), context.hour12)} for the user. Read dates and times the user gives ("tomorrow 5pm") in this time zone.`,
    context.hour12
      ? "Write times in 12-hour form (5:30 pm), as the user has chosen."
      : "Write times in 24-hour form (17:30), as the user has chosen.",
  ];
  const editor = context.editor;
  if (!editor) {
    lines.push("No note or doc is open.");
    return lines.join("\n");
  }

  const label = editor.kind === "doc" ? "doc" : "note";
  lines.push(
    "",
    `## Open ${label}: "${editor.title || "Untitled"}"`,
    `id: ${editor.id} · ${editor.canEdit ? "the user can edit it" : "read-only for the user"}`,
    "",
    "Content as numbered top-level blocks ([n] type, then its Markdown):",
  );
  if (editor.blocks.length === 0) lines.push("(empty)");
  editor.blocks.forEach((block, index) => {
    lines.push(`[${index}] ${block.type}`, block.markdown || "(empty)");
  });
  if (editor.truncated) {
    lines.push(
      "",
      `Blocks far from the cursor are cut to their first line; read_${editor.kind} gives the full text.`,
    );
  }

  lines.push("");
  if (editor.selection) {
    const { fromBlock, toBlock, markdown } = editor.selection;
    const where =
      fromBlock === toBlock
        ? `block [${fromBlock}]`
        : `blocks [${fromBlock}]–[${toBlock}]`;
    lines.push(
      `Selected text (in ${where}):`,
      "<selection>",
      markdown,
      "</selection>",
    );
  } else if (editor.cursor) {
    const { block, before, after } = editor.cursor;
    lines.push(
      `Cursor: in block [${block}], between "${before}" and "${after}".`,
    );
  } else {
    lines.push("The editor isn't focused: no cursor or selection.");
  }
  return lines.join("\n");
}
