import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { Extension } from "@tiptap/react";

/**
 * The `code` input rule only fires on the closing backtick. People used to
 * code editors type the pair first (``), step back inside and then type the
 * word; turn that empty pair into inline code on the first character typed
 * into it, and let the rest of the word follow in code.
 */
export const BacktickPair = Extension.create({
  name: "backtickPair",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey("backtickPair"),
        props: {
          handleTextInput(view, from, to, text) {
            if (from !== to || text.includes("`")) return false;
            const { state } = view;
            const code = state.schema.marks.code;
            const $from = state.doc.resolve(from);
            const parent = $from.parent;
            if (!code || !parent.isTextblock || parent.type.spec.code) {
              return false;
            }
            const offset = $from.parentOffset;
            const before = parent.textBetween(
              Math.max(0, offset - 2),
              offset,
              undefined,
              "￼",
            );
            const after = parent.textBetween(
              offset,
              Math.min(parent.content.size, offset + 2),
              undefined,
              "￼",
            );
            // Exactly one backtick on each side: `|` but not ``|`` (fences).
            if (!before.endsWith("`") || before.endsWith("``")) return false;
            if (!after.startsWith("`") || after.startsWith("``")) return false;

            const tr = state.tr.replaceWith(
              from - 1,
              from + 1,
              state.schema.text(text, [code.create()]),
            );
            const end = from - 1 + text.length;
            tr.setSelection(TextSelection.create(tr.doc, end));
            tr.setStoredMarks([code.create()]);
            view.dispatch(tr);
            return true;
          },
        },
      }),
    ];
  },
});
