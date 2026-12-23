import type { Slice } from "@tiptap/pm/model";
import { Plugin, PluginKey, type Transaction } from "@tiptap/pm/state";
import { Mapping } from "@tiptap/pm/transform";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Editor, JSONContent } from "@tiptap/react";
import type {
  EditToolInput,
  EditToolName,
  EditToolOutput,
} from "@/lib/assistant-edit-tools";
import type { EditorMeta } from "./editor-snapshot";

/** Follows every change to one editor's document from the moment it starts. */
export class DocTracker {
  readonly mapping = new Mapping();
  private readonly onTransaction: (props: { transaction: Transaction }) => void;

  constructor(readonly editor: Editor) {
    this.onTransaction = ({ transaction }) => {
      if (transaction.docChanged)
        this.mapping.appendMapping(transaction.mapping);
    };
    editor.on("transaction", this.onTransaction);
  }

  /** Where `pos` is now, or null when the text around it was deleted. */
  map(pos: number, assoc: -1 | 1) {
    const result = this.mapping.mapResult(pos, assoc);
    return result.deleted ? null : result.pos;
  }

  dispose() {
    this.editor.off("transaction", this.onTransaction);
  }
}

/** What the browser needs to be able to rename the open note or doc. */
export type EditorActions = { rename: (title: string) => void };

/**
 * The editor as it was when a request went out. The model's block numbers
 * and the cursor and selection it saw are kept as positions in that
 * document and mapped forward to wherever they are now.
 */
export type EditBase = {
  editor: Editor;
  meta: EditorMeta;
  actions: EditorActions | null;
  tracker: DocTracker;
  /** Top-level block ranges, by block number. */
  blocks: { from: number; to: number }[];
  selection: { from: number; to: number; inline: boolean } | null;
  cursor: { pos: number; block: number; emptyBlock: boolean } | null;
};

export function createEditBase(
  editor: Editor,
  meta: EditorMeta,
  actions: EditorActions | null,
  focused: boolean,
): EditBase {
  const { doc, selection } = editor.state;
  const blocks: EditBase["blocks"] = [];
  doc.forEach((node, offset) => {
    blocks.push({ from: offset, to: offset + node.nodeSize });
  });
  const { $from, $to } = selection;
  const block = $from.index(0);
  return {
    editor,
    meta,
    actions,
    tracker: new DocTracker(editor),
    blocks,
    selection:
      focused && !selection.empty
        ? {
            from: selection.from,
            to: selection.to,
            inline: $from.sameParent($to) && $from.parent.isTextblock,
          }
        : null,
    cursor:
      focused && selection.empty
        ? {
            pos: selection.from,
            block,
            emptyBlock:
              $from.depth === 1 &&
              $from.parent.isTextblock &&
              $from.parent.content.size === 0,
          }
        : null,
  };
}

/** One applied edit, kept so it can be undone and highlighted. */
export type AppliedEdit = {
  editor: Editor;
  /** Follows the document from just after the edit. */
  tracker: DocTracker;
  /** The new content's range just after the edit. */
  from: number;
  to: number;
  /** What it replaced. */
  old: Slice;
};

/** Transactions the assistant makes carry this, so highlights survive them. */
const AI_EDIT = "assistantEdit";

export const changesKey = new PluginKey<DecorationSet>("assistantChanges");

/**
 * Tints text the assistant just wrote. The tint follows the text as the
 * document changes and clears once the user edits the document themselves.
 */
export const assistantChangesPlugin = new Plugin<DecorationSet>({
  key: changesKey,
  state: {
    init: () => DecorationSet.empty,
    apply(tr, set) {
      const meta = tr.getMeta(changesKey) as
        | { add: { from: number; to: number } }
        | { clear: true }
        | undefined;
      if (meta && "clear" in meta) return DecorationSet.empty;
      if (tr.docChanged && !tr.getMeta(AI_EDIT)) return DecorationSet.empty;
      let next = set.map(tr.mapping, tr.doc);
      if (meta && "add" in meta && meta.add.to > meta.add.from) {
        next = next.add(tr.doc, [
          Decoration.inline(meta.add.from, meta.add.to, {
            class: "assistant-change",
          }),
        ]);
      }
      return next;
    },
  },
  props: {
    decorations: (state) => changesKey.getState(state),
  },
});

export function clearAssistantHighlights(editor: Editor) {
  if (editor.isDestroyed) return;
  editor.view.dispatch(editor.state.tr.setMeta(changesKey, { clear: true }));
}

type Result =
  { ok: true; applied: AppliedEdit | null } | { ok: false; reason: string };

function fail(reason: string): Result {
  return { ok: false, reason };
}

function parseBlocks(editor: Editor, markdown: string): JSONContent[] {
  if (!editor.markdown)
    return [{ type: "paragraph", content: [{ type: "text", text: markdown }] }];
  return editor.markdown.parse(markdown).content ?? [];
}

/** A lone paragraph's inline content, for text going into a paragraph. */
function inlineContent(blocks: JSONContent[]): JSONContent[] | null {
  return blocks.length === 1 && blocks[0].type === "paragraph"
    ? (blocks[0].content ?? [])
    : null;
}

/** The current range of blocks `from..to` from the request's numbering. */
function blockRange(
  base: EditBase,
  from: number,
  to: number,
): { from: number; to: number } | { error: string } {
  if (from > to) [from, to] = [to, from];
  const first = base.blocks[from];
  const last = base.blocks[to];
  if (!first || !last) {
    return { error: `There is no block ${!first ? from : to}.` };
  }
  // Content inserted right before the first block isn't part of it, nor
  // content inserted right after the last.
  const start = base.tracker.mapping.map(first.from, 1);
  const end = base.tracker.mapping.map(last.to, -1);
  if (end <= start) return { error: "Those blocks were removed." };
  return { from: start, to: end };
}

/** Replaces `from..to` with `content`, tinting and recording the result. */
function replace(
  base: EditBase,
  from: number,
  to: number,
  content: JSONContent[],
): Result {
  if (content.length === 0) return remove(base, from, to);
  const { editor } = base;
  const old = editor.state.doc.slice(from, to);
  const during = new DocTracker(editor);
  const ran = editor
    .chain()
    .command(({ tr }) => {
      tr.setMeta(AI_EDIT, true);
      return true;
    })
    .insertContentAt({ from, to }, content, { updateSelection: false })
    .run();
  const newFrom = during.mapping.map(from, -1);
  const newTo = during.mapping.map(to, 1);
  during.dispose();
  if (!ran) return fail("The editor couldn't apply that content.");

  editor.view.dispatch(
    editor.state.tr
      .setMeta(changesKey, { add: { from: newFrom, to: newTo } })
      .setMeta(AI_EDIT, true),
  );
  revealPos(editor, newFrom);
  return {
    ok: true,
    applied: {
      editor,
      tracker: new DocTracker(editor),
      from: newFrom,
      to: newTo,
      old,
    },
  };
}

function remove(base: EditBase, from: number, to: number): Result {
  const { editor } = base;
  const old = editor.state.doc.slice(from, to);
  editor.view.dispatch(editor.state.tr.delete(from, to).setMeta(AI_EDIT, true));
  const at = Math.min(from, editor.state.doc.content.size);
  return {
    ok: true,
    applied: { editor, tracker: new DocTracker(editor), from: at, to: at, old },
  };
}

function revealPos(editor: Editor, pos: number) {
  try {
    const { node } = editor.view.domAtPos(pos);
    const el = node instanceof Element ? node : node.parentElement;
    el?.scrollIntoView({ block: "nearest" });
  } catch {}
}

/** Runs one edit tool on the editor the request was built from. */
export function applyEdit(
  base: EditBase | null,
  name: EditToolName,
  input: EditToolInput,
): Result {
  if (!base) return fail("No note or doc is open.");
  const { editor } = base;
  if (editor.isDestroyed) return fail("The note or doc was closed.");
  if (!base.meta.canEdit) return fail("The user can't edit this.");

  switch (name) {
    case "set_title": {
      const { title } = input as EditToolInput<"set_title">;
      if (!base.actions) return fail("This can't be renamed here.");
      base.actions.rename(title.trim());
      return { ok: true, applied: null };
    }
    case "replace_selection": {
      const { markdown } = input as EditToolInput<"replace_selection">;
      const selection = base.selection;
      if (!selection) return fail("Nothing is selected.");
      const from = base.tracker.map(selection.from, 1);
      const to = base.tracker.map(selection.to, -1);
      if (from === null || to === null || to < from) {
        return fail("The selected text was changed or removed.");
      }
      const blocks = parseBlocks(editor, markdown);
      const content = (selection.inline && inlineContent(blocks)) || blocks;
      return replace(base, from, to, content);
    }
    case "insert_at_cursor": {
      const { markdown } = input as EditToolInput<"insert_at_cursor">;
      const cursor = base.cursor;
      if (!cursor) return fail("There is no cursor; use insert_blocks.");
      const blocks = parseBlocks(editor, markdown);
      // An empty line at the cursor makes way for the new blocks.
      if (cursor.emptyBlock) {
        const range = blockRange(base, cursor.block, cursor.block);
        if (!("error" in range)) {
          return replace(base, range.from, range.to, blocks);
        }
      }
      const pos = base.tracker.map(cursor.pos, 1);
      if (pos === null) return fail("The text at the cursor was removed.");
      return replace(base, pos, pos, inlineContent(blocks) ?? blocks);
    }
    case "replace_blocks": {
      const { from, to, markdown } = input as EditToolInput<"replace_blocks">;
      const range = blockRange(base, from, to);
      if ("error" in range) return fail(range.error);
      return replace(base, range.from, range.to, parseBlocks(editor, markdown));
    }
    case "insert_blocks": {
      const { after, markdown } = input as EditToolInput<"insert_blocks">;
      let pos: number;
      if (after === -1) {
        pos = 0;
      } else {
        const block = base.blocks[after];
        if (!block) return fail(`There is no block ${after}.`);
        // After any blocks an earlier edit already put there.
        pos = base.tracker.mapping.map(block.to, 1);
      }
      return replace(base, pos, pos, parseBlocks(editor, markdown));
    }
    case "delete_blocks": {
      const { from, to } = input as EditToolInput<"delete_blocks">;
      const range = blockRange(base, from, to);
      if ("error" in range) return fail(range.error);
      return remove(base, range.from, range.to);
    }
  }
}

/** Puts back what an applied edit replaced. */
export function revertEdit(edit: AppliedEdit): EditToolOutput {
  const { editor, tracker } = edit;
  if (editor.isDestroyed) {
    return { applied: false, reason: "The note or doc was closed." };
  }
  const from = tracker.mapping.map(edit.from, 1);
  const to = tracker.mapping.map(edit.to, -1);
  if (to < from) {
    return { applied: false, reason: "That text has changed since." };
  }
  try {
    editor.view.dispatch(
      editor.state.tr.replace(from, to, edit.old).setMeta(AI_EDIT, true),
    );
  } catch {
    return { applied: false, reason: "That text has changed since." };
  }
  tracker.dispose();
  return { applied: true };
}

/** Plain text an edit would replace or delete, for the review card. */
export function editTarget(
  base: EditBase | null,
  name: EditToolName,
  input: EditToolInput,
): string | null {
  if (!base || base.editor.isDestroyed) return null;
  const { doc } = base.editor.state;
  const text = (from: number, to: number) =>
    doc.textBetween(from, Math.min(to, doc.content.size), "\n").trim();
  if (name === "replace_selection" && base.selection) {
    const from = base.tracker.map(base.selection.from, 1);
    const to = base.tracker.map(base.selection.to, -1);
    return from !== null && to !== null && to > from ? text(from, to) : null;
  }
  if (name === "replace_blocks" || name === "delete_blocks") {
    const { from, to } = input as EditToolInput<"delete_blocks">;
    const range = blockRange(base, from, to);
    return "error" in range ? null : text(range.from, range.to);
  }
  return null;
}
