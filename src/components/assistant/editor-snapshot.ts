import type { Node as PMNode } from "@tiptap/pm/model";
import type { Editor } from "@tiptap/react";
import type { EditorSnapshot } from "@/lib/assistant-context";

/** Past this many characters of content, far-off blocks shrink to a line. */
const FULL_BUDGET = 40_000;
/** Blocks this close to the cursor always go in whole. */
const NEAR_BLOCKS = 20;
const CLIPPED_LINE = 120;
const AROUND_CURSOR = 200;

export type EditorMeta = {
  kind: "note" | "doc";
  id: string;
  title: string;
  canEdit: boolean;
};

function blockType(node: PMNode) {
  return node.type.name === "heading"
    ? `heading ${node.attrs.level}`
    : node.type.name;
}

function blockMarkdown(editor: Editor, node: PMNode) {
  if (!editor.markdown) return node.textContent;
  return editor.markdown
    .serialize({ type: "doc", content: [node.toJSON()] })
    .trim();
}

/** Index of the top-level block holding `pos`. */
function blockAt(doc: PMNode, pos: number) {
  return doc.resolve(Math.min(pos, doc.content.size)).index(0);
}

/**
 * The open editor as the assistant sees it: numbered top-level blocks, the
 * cursor and the selection. `focused` is false until the user has clicked
 * into the editor, so a cursor parked at the start isn't reported.
 */
export function editorSnapshot(
  editor: Editor,
  meta: EditorMeta,
  focused: boolean,
): EditorSnapshot {
  const { doc, selection } = editor.state;
  const anchor = blockAt(doc, selection.from);

  const blocks: EditorSnapshot["blocks"] = [];
  doc.forEach((node) => {
    blocks.push({
      type: blockType(node),
      markdown: blockMarkdown(editor, node),
    });
  });
  const total = blocks.reduce((sum, block) => sum + block.markdown.length, 0);
  let truncated = false;
  if (total > FULL_BUDGET) {
    blocks.forEach((block, index) => {
      if (Math.abs(index - anchor) <= NEAR_BLOCKS) return;
      const line = block.markdown.split("\n")[0].slice(0, CLIPPED_LINE);
      if (line.length < block.markdown.length) {
        block.markdown = `${line}…`;
        truncated = true;
      }
    });
  }

  let cursor: EditorSnapshot["cursor"] = null;
  let selected: EditorSnapshot["selection"] = null;
  if (focused && !selection.empty) {
    const slice = doc.slice(selection.from, selection.to);
    selected = {
      fromBlock: anchor,
      toBlock: blockAt(doc, selection.to),
      markdown: editor.markdown
        ? editor.markdown
            .serialize({ type: "doc", content: slice.content.toJSON() ?? [] })
            .trim()
        : doc.textBetween(selection.from, selection.to, "\n"),
    };
  } else if (focused) {
    const $pos = selection.$from;
    const start = $pos.depth > 0 ? $pos.start(1) : 0;
    const end = $pos.depth > 0 ? $pos.end(1) : doc.content.size;
    cursor = {
      block: anchor,
      before: doc.textBetween(start, $pos.pos, "\n").slice(-AROUND_CURSOR),
      after: doc.textBetween($pos.pos, end, "\n").slice(0, AROUND_CURSOR),
    };
  }

  return { ...meta, blocks, truncated, cursor, selection: selected };
}
