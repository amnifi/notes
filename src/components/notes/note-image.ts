import Image from "@tiptap/extension-image";
import Paragraph from "@tiptap/extension-paragraph";

/**
 * Obsidian's sizing syntax: `![alt|320](src)` is 320px wide. marked hands
 * back the alt with `\[` and `\]` already unescaped but other escapes kept,
 * so `\|` marks a literal pipe and the last bare `|digits` is the width.
 */
function readAlt(text: string) {
  let alt = "";
  let pipe = -1;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\\" && i + 1 < text.length) {
      alt += text[++i];
      continue;
    }
    if (text[i] === "|") pipe = alt.length;
    alt += text[i];
  }
  const width = pipe >= 0 ? alt.slice(pipe + 1) : "";
  return /^\d+$/.test(width)
    ? { alt: alt.slice(0, pipe), width: Number(width) }
    : { alt, width: null };
}

/** Escape what would end the alt early or read as a width. */
function writeAlt(alt: string) {
  return alt.replace(/[\\[\]|]/g, "\\$&");
}

/**
 * Inline image (so `![alt](src)` round-trips inside its Markdown paragraph)
 * that keeps a dragged width in the alt text. Height always follows the
 * aspect ratio, so only the width is stored.
 */
export const NoteImage = Image.extend({
  parseMarkdown: (token, helpers) => {
    const { alt, width } = readAlt(token.text ?? "");
    return helpers.createNode("image", {
      src: token.href,
      title: token.title,
      alt,
      width,
    });
  },

  renderMarkdown: (node) => {
    const raw: string = node.attrs?.src ?? "";
    // Angle brackets let a destination hold spaces and parentheses.
    const src = /[\s()<>]/.test(raw)
      ? `<${raw.replace(/[<>]/g, encodeURIComponent)}>`
      : raw;
    const width = node.attrs?.width ? Math.round(node.attrs.width) : null;
    const alt = `${writeAlt(node.attrs?.alt ?? "")}${width ? `|${width}` : ""}`;
    const title: string | null = node.attrs?.title;
    return title
      ? `![${alt}](${src} "${title.replace(/["\\]/g, "\\$&")}")`
      : `![${alt}](${src})`;
  },
}).configure({ inline: true });

/**
 * The editor's copy, with corner handles for dragging the width. Tiptap's
 * resizer only commits on `mouseup`, so a touch drag would never save; end
 * it with one when the finger lifts.
 */
export const ResizableNoteImage = NoteImage.extend({
  addNodeView() {
    const render = this.parent?.();
    if (!render) return null;
    return (props) => {
      const view = render(props);
      view.dom?.addEventListener("touchstart", (event) => {
        if (!(event.target as Element).closest("[data-resize-handle]")) return;
        const end = () => {
          document.removeEventListener("touchend", end);
          document.removeEventListener("touchcancel", end);
          document.dispatchEvent(new MouseEvent("mouseup"));
        };
        document.addEventListener("touchend", end);
        document.addEventListener("touchcancel", end);
      });
      return view;
    };
  },
}).configure({
  resize: {
    enabled: true,
    directions: ["top-left", "top-right", "bottom-left", "bottom-right"],
    minWidth: 64,
    minHeight: 32,
    alwaysPreserveAspectRatio: true,
  },
});

/**
 * Tiptap's paragraph lifts a lone `![alt](src)` out to block level, which
 * an inline image can't sit at; keep it inside its paragraph instead. Use in
 * place of StarterKit's paragraph wherever `NoteImage` is.
 */
export const NoteParagraph = Paragraph.extend({
  parseMarkdown(token, helpers) {
    const tokens = token.tokens ?? [];
    if (tokens.length === 1 && tokens[0].type === "image") {
      return helpers.createNode("paragraph", {}, helpers.parseInline(tokens));
    }
    return this.parent?.(token, helpers) ?? [];
  },
});
