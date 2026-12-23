import { Plugin, TextSelection } from "@tiptap/pm/state";
import { mergeAttributes, Node } from "@tiptap/react";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    footnote: {
      /** Add `[^n]` at the cursor and its definition at the end, then type it. */
      insertFootnote: () => ReturnType;
    };
  }
}

const reference = /^\[\^([^\]\s]+)\](?!:)/;
const definition = /^\[\^([^\]\s]+)\]:[ \t]?(.*)(?:\n|$)/;

/** `[^label]` in the text: a superscript that jumps to its note. */
export const FootnoteReference = Node.create({
  name: "footnoteReference",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      label: {
        default: "1",
        parseHTML: (el) => el.getAttribute("data-footnote-ref"),
        renderHTML: (attrs) => ({ "data-footnote-ref": attrs.label }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "sup[data-footnote-ref]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "sup",
      mergeAttributes(HTMLAttributes, {
        class: "footnote-ref",
        role: "doc-noteref",
      }),
      node.attrs.label,
    ];
  },

  renderText: ({ node }) => `[^${node.attrs.label}]`,

  markdownTokenizer: {
    name: "footnoteReference",
    level: "inline",
    start: (src) => src.indexOf("[^"),
    tokenize: (src) => {
      const match = reference.exec(src);
      if (!match) return undefined;
      return { type: "footnoteReference", raw: match[0], label: match[1] };
    },
  },

  parseMarkdown: (token, h) =>
    h.createNode("footnoteReference", { label: token.label }),

  renderMarkdown: (node) => `[^${node.attrs?.label ?? "1"}]`,

  addCommands() {
    return {
      insertFootnote:
        () =>
        ({ state, tr, dispatch }) => {
          const { schema } = state;
          let max = 0;
          state.doc.descendants((node) => {
            if (
              node.type.name === "footnoteReference" ||
              node.type.name === "footnoteDefinition"
            ) {
              const n = Number(node.attrs.label);
              if (Number.isInteger(n)) max = Math.max(max, n);
            }
          });
          const label = String(max + 1);
          if (!dispatch) return true;
          tr.replaceSelectionWith(
            schema.nodes.footnoteReference.create({ label }),
            false,
          );
          const end = tr.doc.content.size;
          tr.insert(end, schema.nodes.footnoteDefinition.create({ label }));
          tr.setSelection(TextSelection.create(tr.doc, end + 1));
          tr.scrollIntoView();
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handleClick: (view, _pos, event) =>
            jumpToFootnote(view.dom, event.target as Element),
        },
      }),
    ];
  },
});

/** `[^label]: text`, the note itself, listed where it was written. */
export const FootnoteDefinition = Node.create({
  name: "footnoteDefinition",
  group: "block",
  content: "inline*",
  defining: true,

  addAttributes() {
    return {
      label: {
        default: "1",
        parseHTML: (el) => el.getAttribute("data-footnote-def"),
        renderHTML: (attrs) => ({ "data-footnote-def": attrs.label }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-footnote-def]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        class: "footnote-def",
        role: "doc-footnote",
      }),
      0,
    ];
  },

  markdownTokenizer: {
    name: "footnoteDefinition",
    level: "block",
    // marked passes the text after a paragraph's first character, so only
    // a match right after a newline is a real line start.
    start: (src) => src.search(/(?<=\n)\[\^[^\]\s]+\]:/),
    tokenize: (src, _tokens, lexer) => {
      const match = definition.exec(src);
      if (!match) return undefined;
      // Indented lines right after continue the note.
      let raw = match[0];
      let text = match[2];
      const rest = src.slice(raw.length).split("\n");
      for (const line of rest) {
        if (!/^(?: {2,}|\t)\S/.test(line)) break;
        raw += `${line}\n`;
        text += ` ${line.trim()}`;
      }
      return {
        type: "footnoteDefinition",
        raw,
        label: match[1],
        tokens: lexer.inlineTokens(text.trim()),
      };
    },
  },

  parseMarkdown: (token, h) =>
    h.createNode(
      "footnoteDefinition",
      { label: token.label },
      h.parseInline(token.tokens ?? []),
    ),

  renderMarkdown: (node, h) =>
    `[^${node.attrs?.label ?? "1"}]: ${h.renderChildren(node.content ?? []).trim()}`,

  addKeyboardShortcuts() {
    return {
      // Enter leaves the note for a fresh paragraph instead of splitting it.
      Enter: ({ editor }) => {
        const { $from, empty } = editor.state.selection;
        if (!empty || $from.parent.type.name !== this.name) return false;
        return editor
          .chain()
          .insertContentAt($from.after(), { type: "paragraph" })
          .setTextSelection($from.after() + 1)
          .run();
      },
    };
  },
});

/** Scroll from a footnote mark to its note, or back. */
export function jumpToFootnote(root: HTMLElement, target: Element) {
  const ref = target.closest("[data-footnote-ref]");
  if (ref) {
    const label = ref.getAttribute("data-footnote-ref");
    const note = root.querySelector(
      `[data-footnote-def="${CSS.escape(label ?? "")}"]`,
    );
    const less = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    note?.scrollIntoView({
      behavior: less ? "auto" : "smooth",
      block: "center",
    });
    return Boolean(note);
  }
  return false;
}
