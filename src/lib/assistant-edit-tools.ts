import { tool } from "ai";
import { z } from "zod";

/**
 * Tools that change the open note or doc. They have no `execute`: the
 * browser runs them on the live editor (`components/assistant/apply-edit`),
 * straight away or after the user accepts, and sends the result back.
 *
 * Block numbers are the ones in the context sent with the same request; the
 * browser maps them over any edits made since, so several edits in one step
 * can all use that numbering.
 */

const markdown = z
  .string()
  .max(100_000)
  .describe("Content in the editor's Markdown (see Editor components).");
const block = z.number().int().min(0).describe("A block number.");

export const editToolInputs = {
  replace_selection: z.object({ markdown }),
  insert_at_cursor: z.object({ markdown }),
  replace_blocks: z.object({ from: block, to: block, markdown }),
  insert_blocks: z.object({
    after: z
      .number()
      .int()
      .min(-1)
      .describe("Insert after this block; -1 inserts at the very top."),
    markdown,
  }),
  delete_blocks: z.object({ from: block, to: block }),
  set_title: z.object({ title: z.string().min(1).max(300) }),
};

export type EditToolName = keyof typeof editToolInputs;
export type EditToolInput<T extends EditToolName = EditToolName> = z.infer<
  (typeof editToolInputs)[T]
>;

export const EDIT_TOOL_NAMES = Object.keys(editToolInputs) as EditToolName[];

export function isEditTool(name: string): name is EditToolName {
  return name in editToolInputs;
}

export function editTools() {
  return {
    replace_selection: tool({
      description:
        "Replace the user's selected text with new content. Only when there is a selection.",
      inputSchema: editToolInputs.replace_selection,
    }),
    insert_at_cursor: tool({
      description:
        "Insert content at the user's cursor. Only when there is a cursor and no selection.",
      inputSchema: editToolInputs.insert_at_cursor,
    }),
    replace_blocks: tool({
      description:
        "Replace blocks from..to (inclusive) with new content. Use for rewriting paragraphs, sections, lists or tables.",
      inputSchema: editToolInputs.replace_blocks,
    }),
    insert_blocks: tool({
      description:
        "Insert new blocks after a block (or at the top with -1), e.g. to add a section, table or callout.",
      inputSchema: editToolInputs.insert_blocks,
    }),
    delete_blocks: tool({
      description: "Delete blocks from..to (inclusive).",
      inputSchema: editToolInputs.delete_blocks,
    }),
    set_title: tool({
      description: "Rename the open note or doc.",
      inputSchema: editToolInputs.set_title,
    }),
  };
}

/** What an edit tool sends back to the model. */
export type EditToolOutput =
  { applied: true } | { applied: false; reason: string };
