"use client";

import {
  mergeAttributes,
  Node,
  NodeViewWrapper,
  type ReactNodeViewProps,
  ReactNodeViewRenderer,
} from "@tiptap/react";
import DOMPurify from "dompurify";
import { CodeIcon, EyeIcon, GlobeIcon, Trash2Icon } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFinePointer } from "@/hooks/use-fine-pointer";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    htmlBlock: {
      /** Insert raw HTML; empty opens the "embed a link" form. */
      insertHtmlBlock: (html?: string) => ReturnType;
    };
  }
}

/** Tags that open an HTML block on their own (CommonMark's types 1 and 6). */
const BLOCK_TAGS = new Set(
  "address article aside audio blockquote center details dialog div dl fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr iframe main nav ol p picture pre section style summary table ul video".split(
    " ",
  ),
);
const openTag = /^ {0,3}<([a-zA-Z][\w-]*)(?:\s[^>]*)?\/?>/;
/** A complete open or close tag alone on its line (CommonMark type 7). */
const loneTag = /^ {0,3}<\/?[a-zA-Z][\w-]*(?:\s[^>]*)?\/?>[ \t]*(?:\n|$)/;

/** Styles HTML inside a line of text may use: how the text looks, not where. */
const INLINE_STYLES =
  /^(?:color|background-color|font-(?:family|size|style|weight)|text-(?:decoration|transform).*|vertical-align|letter-spacing)$/;

/**
 * Frames are sandboxed and https only; scripts and handlers never survive.
 * A block is also kept inside its own box by `CONTAINED`; HTML in a line of
 * text can't be, so `inline` leaves out whatever could reach past the line.
 */
export function sanitizeHtml(html: string, inline = false) {
  const clean = DOMPurify.sanitize(html, {
    ADD_TAGS: ["iframe"],
    ADD_ATTR: [
      "allowfullscreen",
      "frameborder",
      "loading",
      "referrerpolicy",
      "target",
    ],
    FORBID_TAGS: [
      "style",
      "form",
      "input",
      "button",
      ...(inline ? ["iframe", "dialog"] : []),
    ],
    // The app's own classes could cover the page just as well as a style.
    FORBID_ATTR: ["class", "popover"],
    RETURN_DOM_FRAGMENT: true,
  });
  if (!clean) return "";
  if (inline) {
    for (const el of clean.querySelectorAll<HTMLElement>("[style]")) {
      for (const name of [...el.style]) {
        if (!INLINE_STYLES.test(name)) el.style.removeProperty(name);
      }
    }
  }
  for (const frame of clean.querySelectorAll("iframe")) {
    const src = frame.getAttribute("src") ?? "";
    if (!src.startsWith("https://")) {
      frame.remove();
      continue;
    }
    frame.setAttribute(
      "sandbox",
      "allow-scripts allow-same-origin allow-popups allow-presentation allow-forms",
    );
    // Never the camera, microphone or location, whatever the block asks for.
    frame.setAttribute("allow", "fullscreen; picture-in-picture");
    frame.setAttribute("loading", "lazy");
    if (!frame.getAttribute("title")) {
      let host = "";
      try {
        host = new URL(src).hostname.replace(/^www\./, "");
      } catch {}
      frame.setAttribute(
        "title",
        host ? `Embedded page: ${host}` : "Embedded page",
      );
    }
    frame.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
  }
  for (const link of clean.querySelectorAll("a[target]")) {
    link.setAttribute("rel", "noopener noreferrer");
  }
  const box = document.createElement("div");
  box.append(clean);
  return box.innerHTML;
}

/**
 * Keeps a block inside its own box: a `position: fixed` in it is placed
 * against the box and cut off at its edge, so a page someone shares can't
 * cover the app with, say, a fake log-in.
 */
const CONTAINED = { contain: "layout paint" } as const;

/** The address to frame for a link: video sites need their player URL. */
export function embedUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  url.protocol = "https:";
  const host = url.hostname.replace(/^www\.|^m\./, "");
  const youtube =
    host === "youtu.be"
      ? url.pathname.slice(1)
      : host === "youtube.com"
        ? (url.searchParams.get("v") ??
          /^\/(?:shorts|embed|live)\/([\w-]+)/.exec(url.pathname)?.[1])
        : null;
  if (youtube) {
    return `https://www.youtube-nocookie.com/embed/${youtube}`;
  }
  const vimeo = host === "vimeo.com" && /^\/(\d+)/.exec(url.pathname)?.[1];
  if (vimeo) return `https://player.vimeo.com/video/${vimeo}`;
  if (host === "loom.com") {
    return url.href.replace("/share/", "/embed/");
  }
  return url.href;
}

function frameFor(src: string) {
  return `<iframe src="${src.replace(/"/g, "&quot;")}" width="100%" height="400" allowfullscreen></iframe>`;
}

/**
 * Raw HTML in the Markdown (Obsidian's "HTML content"), shown sanitized.
 * Also how web pages are embedded: an `<iframe>` block.
 */
export const HtmlBlock = Node.create({
  name: "htmlBlock",
  group: "block",
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      html: { default: "" },
    };
  },

  parseHTML() {
    return [
      {
        tag: "div[data-html-block]",
        getAttrs: (el) => ({ html: el.getAttribute("data-html") ?? "" }),
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-html-block": "",
        "data-html": node.attrs.html,
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(HtmlBlockView);
  },

  markdownTokenizer: {
    name: "htmlBlock",
    level: "block",
    // Line starts only (see footnotes.ts).
    start: (src) => src.search(/(?<=\n) {0,3}<[a-zA-Z!/]/),
    tokenize: (src) => {
      const tag = openTag.exec(src)?.[1]?.toLowerCase();
      const comment = /^ {0,3}<!--/.test(src);
      if (!comment && !(tag && BLOCK_TAGS.has(tag)) && !loneTag.test(src)) {
        return undefined;
      }
      // Up to the first blank line, or the end of a comment.
      const end = comment ? src.indexOf("-->") + 3 : src.search(/\n[ \t]*\n/);
      const raw =
        end <= 2 || end < 0 ? src : src.slice(0, comment ? end : end + 1);
      return { type: "htmlBlock", raw, html: raw.trim() };
    },
  },

  parseMarkdown: (token, h) => h.createNode("htmlBlock", { html: token.html }),

  renderMarkdown: (node) => (node.attrs?.html ?? "").trim(),

  addCommands() {
    return {
      insertHtmlBlock:
        (html = "") =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { html } }),
    };
  },
});

function HtmlBlockView({
  node,
  updateAttributes,
  editor,
  deleteNode,
  selected,
}: ReactNodeViewProps) {
  const html: string = node.attrs.html;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(html);
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const finePointer = useFinePointer();
  const safe = useMemo(() => (html ? sanitizeHtml(html) : ""), [html]);
  const editable = editor.isEditable;

  if (!html && editable) {
    return (
      <NodeViewWrapper
        className="html-block"
        data-selected={selected || undefined}
      >
        <form
          contentEditable={false}
          className="flex flex-col gap-2 rounded-lg border bg-card p-3 sm:flex-row sm:items-center"
          onSubmit={(event) => {
            event.preventDefault();
            const src = embedUrl(link);
            if (src) {
              setLinkError(null);
              updateAttributes({ html: frameFor(src) });
              return;
            }
            setLinkError(
              "That isn't a link we can embed. Paste a full address that starts with https://.",
            );
            (
              event.currentTarget.elements.namedItem(
                "embed-link",
              ) as HTMLElement | null
            )?.focus();
          }}
        >
          <GlobeIcon
            aria-hidden="true"
            className="hidden size-4 shrink-0 text-muted-foreground sm:block"
          />
          <Input
            autoFocus={finePointer}
            name="embed-link"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            value={link}
            onChange={(event) => {
              setLink(event.target.value);
              setLinkError(null);
            }}
            placeholder="Paste a link to embed (YouTube, Figma, any https page)…"
            aria-label="Link to embed"
            aria-invalid={linkError !== null}
            aria-describedby={linkError ? "embed-link-error" : undefined}
            className="h-10 flex-1 text-base sm:h-8 sm:text-sm"
          />
          <div className="flex gap-2">
            <Button type="submit" className="h-10 flex-1 sm:h-8">
              Embed
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-10 sm:h-8"
              onClick={() => setEditing(true)}
              hidden={editing}
            >
              <CodeIcon data-icon="inline-start" />
              HTML
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-10 sm:size-8"
              aria-label="Remove embed"
              onClick={deleteNode}
            >
              <Trash2Icon />
            </Button>
          </div>
        </form>
        {linkError ? (
          <p
            id="embed-link-error"
            role="alert"
            contentEditable={false}
            className="px-1 pt-1.5 text-sm text-destructive"
          >
            {linkError}
          </p>
        ) : null}
        {editing ? (
          <HtmlSource
            draft={draft}
            setDraft={setDraft}
            onDone={() => {
              setEditing(false);
              if (draft.trim()) updateAttributes({ html: draft.trim() });
            }}
          />
        ) : null}
      </NodeViewWrapper>
    );
  }

  return (
    <NodeViewWrapper
      className="html-block group/html"
      data-selected={selected || undefined}
    >
      {editable ? (
        <div
          contentEditable={false}
          className="flex justify-end gap-1 pb-1 opacity-100 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within/html:opacity-100 [@media(hover:hover)]:group-hover/html:opacity-100"
        >
          <Button
            type="button"
            variant="ghost"
            className="h-10 text-xs text-muted-foreground sm:h-7"
            onClick={() => {
              setDraft(html);
              setEditing((value) => !value);
            }}
          >
            {editing ? (
              <EyeIcon data-icon="inline-start" />
            ) : (
              <CodeIcon data-icon="inline-start" />
            )}
            {editing ? "Preview" : "Edit HTML"}
          </Button>
        </div>
      ) : null}
      {editing ? (
        <HtmlSource
          draft={draft}
          setDraft={setDraft}
          onDone={() => {
            setEditing(false);
            updateAttributes({ html: draft.trim() });
          }}
        />
      ) : (
        <div
          contentEditable={false}
          className="html-block-render"
          style={CONTAINED}
          // Sanitized above: no scripts, handlers or non-https frames.
          // biome-ignore lint/security/noDangerouslySetInnerHtml: sanitized
          dangerouslySetInnerHTML={{ __html: safe }}
        />
      )}
    </NodeViewWrapper>
  );
}

function HtmlSource({
  draft,
  setDraft,
  onDone,
}: {
  draft: string;
  setDraft: (value: string) => void;
  onDone: () => void;
}) {
  return (
    <div contentEditable={false} className="flex flex-col gap-2 pt-2">
      <textarea
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          // Keep the editor's own shortcuts out of the textarea.
          event.stopPropagation();
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey))
            onDone();
        }}
        aria-label="HTML source"
        name="html-source"
        autoComplete="off"
        spellCheck={false}
        rows={6}
        className="field-sizing-content min-h-24 w-full resize-none rounded-xl border bg-background p-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 sm:text-sm"
      />
      <div className="flex justify-end">
        <Button type="button" className="h-10 sm:h-8" onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  );
}

/** Inline tags Markdown has no syntax for, kept as written. */
const INLINE_TAGS =
  "abbr|b|bdi|br|cite|del|dfn|font|i|ins|kbd|mark|q|s|samp|small|span|strong|sub|sup|time|u|var";
const inlineHtml = new RegExp(
  `^<(${INLINE_TAGS})\\b[^>]*>(?:[^<]*?(?:<(?!/\\1>)[^<]*?)*?</\\1>)?`,
  "i",
);

/**
 * Inline HTML such as `<kbd>Ctrl</kbd>` or `<sup>2</sup>`: shown rendered
 * (sanitized) and written back verbatim, where it would otherwise be lost.
 */
export const HtmlInline = Node.create({
  name: "htmlInline",
  group: "inline",
  inline: true,
  atom: true,

  addAttributes() {
    return { html: { default: "" } };
  },

  parseHTML() {
    return [
      {
        tag: "span[data-html-inline]",
        getAttrs: (el) => ({ html: el.getAttribute("data-html") ?? "" }),
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(HTMLAttributes, {
        "data-html-inline": "",
        "data-html": node.attrs.html,
      }),
    ];
  },

  renderText: ({ node }) => node.attrs.html,

  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement("span");
      dom.className = "html-inline";
      dom.title = node.attrs.html;
      dom.innerHTML = sanitizeHtml(node.attrs.html, true);
      return { dom };
    };
  },

  markdownTokenizer: {
    name: "htmlInline",
    level: "inline",
    start: (src) => src.search(new RegExp(`<(?:${INLINE_TAGS})\\b`, "i")),
    tokenize: (src) => {
      const match = inlineHtml.exec(src);
      if (!match) return undefined;
      return { type: "htmlInline", raw: match[0], html: match[0] };
    },
  },

  parseMarkdown: (token, h) => h.createNode("htmlInline", { html: token.html }),

  renderMarkdown: (node) => node.attrs?.html ?? "",
});
