import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Extension } from "@tiptap/react";
import { unwrapPartialQuotes } from "./clipboard-slice";

/** Lines that only mean something in Markdown; plain prose pastes as-is. */
const markdownHint =
  /^(#{1,6}\s|\s*[-*+]\s|\s*\d+[.)]\s|>\s|```|\s*[-*+]\s\[[ xX]\]\s|\|.*\|)|\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\)/m;

/**
 * Copy and cut put Markdown on the clipboard as plain text (the rich HTML
 * copy stays alongside it), and pasting Markdown text turns it into blocks.
 * Part of a quote or callout copies without the wrapper.
 */
export const MarkdownClipboard = Extension.create({
  name: "markdownClipboard",

  addProseMirrorPlugins() {
    const editor = this.editor;
    return [
      new Plugin({
        key: new PluginKey("markdownClipboard"),
        props: {
          transformCopied: (slice, view) =>
            unwrapPartialQuotes(slice, view.state.selection),
          clipboardTextSerializer: (slice, view) => {
            const plain = () =>
              slice.content.textBetween(0, slice.content.size, "\n\n");
            const { $from, $to } = view.state.selection;
            // A selection inside one code block copies its raw text.
            if ($from.parent.type.spec.code && $from.sameParent($to)) {
              return plain();
            }
            if (!editor.markdown) return plain();
            return editor.markdown
              .serialize({ type: "doc", content: slice.content.toJSON() ?? [] })
              .trim();
          },
          handlePaste: (view, event) => {
            const data = event.clipboardData;
            const text = data?.getData("text/plain");
            if (!data || !text || data.getData("text/html")) return false;
            if (view.state.selection.$from.parent.type.spec.code) return false;
            if (!editor.markdown || !markdownHint.test(text)) return false;
            return editor.commands.insertContent(text, {
              contentType: "markdown",
            });
          },
        },
      }),
    ];
  },
});
