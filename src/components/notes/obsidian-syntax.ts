import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { Extension } from "@tiptap/react";
import { BLOCK_ID_PATTERN, TAG_PATTERN } from "@/lib/markdown-syntax";
import { textRuns } from "./text-runs";

export type ObsidianSyntaxOptions = {
  /** Opens the page listing everything with the tag. */
  onTagClick?: (tag: string) => void;
};

const key = new PluginKey<DecorationSet>("obsidianSyntax");

function decorate(doc: PMNode) {
  const decorations: Decoration[] = [];
  // `%%hidden%%` comments, dimmed while editing and hidden when reading. One
  // may run across paragraphs, so whether a comment is open carries over.
  let open = false;
  for (const { node, pos, text, at } of textRuns(doc, { skipCode: true })) {
    const segments: [number, number][] = [];
    let start = open ? 0 : -1;
    for (const marker of text.matchAll(/%%/g)) {
      if (open) segments.push([start, marker.index + 2]);
      else start = marker.index;
      open = !open;
    }
    if (open) segments.push([start, text.length]);
    for (const [from, to] of segments) {
      if (from === 0 && to === text.length) {
        // The whole block is inside a comment: hide it, not just its text.
        decorations.push(
          Decoration.node(pos, pos + node.nodeSize, { class: "md-comment" }),
        );
        continue;
      }
      const a = from === 0 ? -1 : at(from);
      const b = to === text.length ? -1 : at(to - 1);
      decorations.push(
        Decoration.inline(
          a < 0 ? pos + 1 : a,
          b < 0 ? pos + node.nodeSize - 1 : b + 1,
          { class: "md-comment" },
        ),
      );
    }
    for (const match of text.matchAll(TAG_PATTERN)) {
      const start = match.index + match[1].length;
      const from = at(start);
      const to = at(start + match[2].length);
      if (from < 0 || to < 0) continue;
      decorations.push(
        Decoration.inline(from, to + 1, {
          class: "md-tag",
          "data-tag": match[2],
        }),
      );
    }
    const id = BLOCK_ID_PATTERN.exec(text);
    if (id) {
      const start = text.length - id[1].length - 1;
      const from = at(start);
      if (from >= 0) {
        decorations.push(
          Decoration.inline(from, from + id[1].length + 1, {
            class: "md-block-id",
          }),
          Decoration.node(pos, pos + node.nodeSize, {
            "data-block-id": id[1],
          }),
        );
      }
    }
  }
  return DecorationSet.create(doc, decorations);
}

/**
 * Obsidian's inline syntax that stays plain text in the Markdown: `#tags`,
 * `%%comments%%` and `^block-ids`, styled with decorations so the text
 * round-trips untouched.
 */
export const ObsidianSyntax = Extension.create<ObsidianSyntaxOptions>({
  name: "obsidianSyntax",

  addOptions() {
    return { onTagClick: undefined };
  },

  addProseMirrorPlugins() {
    const options = this.options;
    return [
      new Plugin<DecorationSet>({
        key,
        state: {
          init: (_, state) => decorate(state.doc),
          apply: (tr, set) => (tr.docChanged ? decorate(tr.doc) : set),
        },
        props: {
          decorations: (state) => key.getState(state),
          handleClick: (_view, _pos, event) => {
            const tag = (event.target as Element).closest?.("[data-tag]");
            if (!tag || !options.onTagClick) return false;
            // While typing, a plain click just places the cursor.
            if (_view.editable && !(event.metaKey || event.ctrlKey)) {
              return false;
            }
            options.onTagClick(tag.getAttribute("data-tag") ?? "");
            return true;
          },
        },
      }),
    ];
  },
});
