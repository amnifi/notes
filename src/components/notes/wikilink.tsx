"use client";

import { Plugin, PluginKey } from "@tiptap/pm/state";
import {
  type AnyExtension,
  type Editor,
  EditorContent,
  Extension,
  InputRule,
  mergeAttributes,
  Node,
  NodeViewWrapper,
  type ReactNodeViewProps,
  ReactNodeViewRenderer,
  ReactRenderer,
  useEditor,
} from "@tiptap/react";
import Suggestion, { type SuggestionProps } from "@tiptap/suggestion";
import {
  ArrowUpRightIcon,
  FilePlus2Icon,
  FileTextIcon,
  InboxIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { EmbedResult } from "@/app/app/v1/link-actions";
import { Skeleton } from "@/components/ui/skeleton";
import type { LinkTarget } from "@/lib/links";
import type { SlashItem } from "./slash-command";
import { SlashMenu, type SlashMenuHandle } from "./slash-menu";

export type WikiTarget = { target: string; anchor: string | null };

/** `Title#Heading|Alias` → its parts; `#Heading` alone means this doc. */
function splitLink(inner: string) {
  const bar = inner.indexOf("|");
  const path = bar < 0 ? inner : inner.slice(0, bar);
  const alias = bar < 0 ? null : inner.slice(bar + 1).trim() || null;
  const hash = path.indexOf("#");
  return {
    target: (hash < 0 ? path : path.slice(0, hash)).trim(),
    anchor: hash < 0 ? null : path.slice(hash + 1).trim() || null,
    alias,
  };
}

function joinLink(attrs: {
  target?: string;
  anchor?: string | null;
  alias?: string | null;
}) {
  return `${attrs.target ?? ""}${attrs.anchor ? `#${attrs.anchor}` : ""}${attrs.alias ? `|${attrs.alias}` : ""}`;
}

const linkPattern = /^\[\[([^\]\n]+)\]\]/;

/**
 * Obsidian's `[[Title]]`, `[[Title#Heading]]`, `[[Title#^block]]` and
 * `[[Title|shown text]]`, linking by title.
 */
export const WikiLink = Node.create<{
  onOpen?: (link: WikiTarget) => void;
}>({
  name: "wikiLink",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addOptions() {
    return { onOpen: undefined };
  },

  addAttributes() {
    return {
      target: { default: "" },
      anchor: { default: null },
      alias: { default: null },
    };
  },

  parseHTML() {
    return [
      {
        tag: "a[data-wikilink]",
        getAttrs: (el) => splitLink(el.getAttribute("data-wikilink") ?? ""),
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const { target, anchor, alias } = node.attrs;
    const shown =
      alias ??
      (target
        ? `${target}${anchor ? ` › ${anchor.replace(/^\^/, "")}` : ""}`
        : (anchor?.replace(/^\^/, "") ?? ""));
    // Where nothing opens the link (a public page) it isn't a dead "#" link.
    const opens = Boolean(this.options.onOpen);
    return [
      "a",
      mergeAttributes(
        HTMLAttributes,
        {
          "data-wikilink": joinLink(node.attrs),
          class: "wikilink",
        },
        opens ? { href: "#", role: "link" } : {},
      ),
      shown,
    ];
  },

  renderText: ({ node }) => `[[${joinLink(node.attrs)}]]`,

  markdownTokenizer: {
    name: "wikiLink",
    level: "inline",
    start: (src) => src.indexOf("[["),
    tokenize: (src) => {
      const match = linkPattern.exec(src);
      if (!match) return undefined;
      return { type: "wikiLink", raw: match[0], ...splitLink(match[1]) };
    },
  },

  parseMarkdown: (token, h) =>
    h.createNode("wikiLink", {
      target: token.target,
      anchor: token.anchor,
      alias: token.alias,
    }),

  renderMarkdown: (node) => `[[${joinLink(node.attrs ?? {})}]]`,

  addInputRules() {
    return [
      new InputRule({
        // Typed in full: `[[Title]]` becomes a link (escaped `\[` included).
        find: /(?<!!)\[\[([^\]\n]+)\]\]$/,
        handler: ({ range, match, chain }) => {
          chain()
            .deleteRange(range)
            .insertContent({ type: this.name, attrs: splitLink(match[1]) })
            .run();
        },
      }),
    ];
  },

  addProseMirrorPlugins() {
    const onOpen = () => this.options.onOpen;
    return [
      new Plugin({
        props: {
          handleClick: (_view, _pos, event) => {
            const link = (event.target as Element).closest?.("[data-wikilink]");
            const open = onOpen();
            if (!link || !open) return false;
            event.preventDefault();
            const { target, anchor } = splitLink(
              link.getAttribute("data-wikilink") ?? "",
            );
            open({ target, anchor });
            return true;
          },
        },
      }),
    ];
  },
});

/** `![[Title]]` on its own line: the other doc (or one section) shown inline. */
export const DocEmbed = Node.create<{
  load?: (target: string, anchor: string | null) => Promise<EmbedResult>;
  onOpen?: (link: WikiTarget) => void;
  /** Extensions for the embedded body; it never embeds again. */
  extensions?: () => AnyExtension[];
}>({
  name: "docEmbed",
  group: "block",
  atom: true,
  draggable: true,

  addOptions() {
    return { load: undefined, onOpen: undefined, extensions: undefined };
  },

  addAttributes() {
    return {
      target: { default: "" },
      anchor: { default: null },
      alias: { default: null },
    };
  },

  parseHTML() {
    return [
      {
        tag: "div[data-doc-embed]",
        getAttrs: (el) => splitLink(el.getAttribute("data-doc-embed") ?? ""),
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-doc-embed": joinLink(node.attrs),
      }),
      `![[${joinLink(node.attrs)}]]`,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(DocEmbedView);
  },

  markdownTokenizer: {
    name: "docEmbed",
    level: "block",
    start: (src) => src.search(/(?<=\n)!\[\[/),
    tokenize: (src) => {
      const match = /^!\[\[([^\]\n]+)\]\][ \t]*(?:\n|$)/.exec(src);
      if (!match) return undefined;
      return { type: "docEmbed", raw: match[0], ...splitLink(match[1]) };
    },
  },

  parseMarkdown: (token, h) =>
    h.createNode("docEmbed", {
      target: token.target,
      anchor: token.anchor,
      alias: token.alias,
    }),

  renderMarkdown: (node) => `![[${joinLink(node.attrs ?? {})}]]`,

  addInputRules() {
    return [
      new InputRule({
        find: /^!\[\[([^\]\n]+)\]\]$/,
        handler: ({ state, range, match, chain }) => {
          const $from = state.doc.resolve(range.from);
          if ($from.parent.type.name !== "paragraph") return null;
          chain()
            .deleteRange({ from: $from.before(), to: $from.after() })
            .insertContentAt($from.before(), {
              type: this.name,
              attrs: splitLink(match[1]),
            })
            .run();
        },
      }),
    ];
  },
});

function DocEmbedView({ node, extension, selected }: ReactNodeViewProps) {
  const options = extension.options as {
    load?: (target: string, anchor: string | null) => Promise<EmbedResult>;
    onOpen?: (link: WikiTarget) => void;
    extensions?: () => AnyExtension[];
  };
  const target: string = node.attrs.target;
  const anchor: string | null = node.attrs.anchor;
  const [loaded, setLoaded] = useState<{
    target: string;
    anchor: string | null;
    result: EmbedResult;
  } | null>(null);
  // Nothing to show until this link's own target is in.
  const result =
    loaded?.target === target && loaded.anchor === anchor
      ? loaded.result
      : null;

  useEffect(() => {
    if (!options.load) return;
    let live = true;
    const show = (result: EmbedResult) => {
      if (live) setLoaded({ target, anchor, result });
    };
    options
      .load(target, anchor)
      .then(show)
      .catch(() => show({ found: false }));
    return () => {
      live = false;
    };
  }, [options.load, target, anchor]);

  const label = `${target}${anchor ? ` › ${anchor.replace(/^\^/, "")}` : ""}`;
  const KindIcon =
    result?.found && result.kind === "note" ? InboxIcon : FileTextIcon;

  return (
    <NodeViewWrapper
      className="doc-embed"
      data-selected={selected || undefined}
    >
      <div
        contentEditable={false}
        className="flex flex-col gap-2 rounded-lg border bg-card p-3 sm:p-3.5"
      >
        <div className="flex items-center gap-2 text-sm">
          <KindIcon
            aria-hidden="true"
            className="size-4 shrink-0 fill-primary/15 text-primary"
          />
          <span className="min-w-0 flex-1 truncate font-bold">
            {label || "Embed"}
          </span>
          {options.onOpen ? (
            <button
              type="button"
              onClick={() => options.onOpen?.({ target, anchor })}
              className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 sm:size-7"
              aria-label={`Open ${label}`}
              title="Open"
            >
              <ArrowUpRightIcon className="size-4" />
            </button>
          ) : null}
        </div>
        {!options.load ? null : result === null ? (
          <div className="flex flex-col gap-2" aria-hidden="true">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ) : !result.found ? (
          <p className="text-sm text-muted-foreground">
            Nothing is called “{target}” yet.
          </p>
        ) : (
          <>
            {result.missingSection ? (
              <p className="text-sm text-muted-foreground">
                No “{anchor}” section; showing the whole page.
              </p>
            ) : null}
            {options.extensions ? (
              <EmbedBody
                markdown={result.content}
                extensions={options.extensions}
              />
            ) : null}
          </>
        )}
      </div>
    </NodeViewWrapper>
  );
}

function EmbedBody({
  markdown,
  extensions,
}: {
  markdown: string;
  extensions: () => AnyExtension[];
}) {
  const editor = useEditor({
    immediatelyRender: false,
    editable: false,
    extensions: extensions(),
    content: markdown,
    contentType: "markdown",
    editorProps: { attributes: { class: "note-content embed-content" } },
  });
  return editor ? <EditorContent editor={editor} /> : null;
}

/** The `[[` menu: matching titles, then an entry to link a new title. */
export const WikiLinkSuggestion = Extension.create<{
  search?: (query: string) => Promise<LinkTarget[]>;
}>({
  name: "wikiLinkSuggestion",

  addOptions() {
    return { search: undefined };
  },

  addProseMirrorPlugins() {
    const search = this.options.search;
    if (!search) return [];
    return [
      Suggestion<SlashItem, SlashItem>({
        editor: this.editor,
        pluginKey: new PluginKey("wikiLinkSuggestion"),
        char: "[[",
        allowSpaces: true,
        startOfLine: false,
        allowedPrefixes: null,
        placement: "bottom-start",
        allow: ({ state, range }) => {
          const { parent } = state.doc.resolve(range.from);
          return !parent.type.spec.code;
        },
        items: async ({ query }) => {
          const q = query.replace(/\]+$/, "");
          const hits = await search(q).catch(() => []);
          const items: SlashItem[] = hits.map((hit) => ({
            title: hit.title === "untitled" ? "Untitled" : hit.title,
            description: hit.kind === "doc" ? "Doc" : "Note",
            icon: hit.kind === "doc" ? FileTextIcon : InboxIcon,
            keywords: [],
            run: (chain) =>
              chain.insertContent([
                { type: "wikiLink", attrs: { target: hit.title } },
                { type: "text", text: " " },
              ]),
          }));
          const exact = hits.some(
            (hit) => hit.title.toLowerCase() === q.trim().toLowerCase(),
          );
          if (q.trim() && !exact) {
            items.push({
              title: q.trim(),
              description: "Link to a new page",
              icon: FilePlus2Icon,
              keywords: [],
              run: (chain) =>
                chain.insertContent([
                  { type: "wikiLink", attrs: splitLink(q.trim()) },
                  { type: "text", text: " " },
                ]),
            });
          }
          return items;
        },
        command: ({ editor, range, props }) => {
          const { doc } = editor.state;
          // Swallow an auto-closed `]]` after the query too.
          const after = doc.textBetween(
            range.to,
            Math.min(range.to + 2, doc.content.size),
          );
          const to = range.to + (after.match(/^\]{1,2}/)?.[0].length ?? 0);
          // `![[` alone on a line embeds the page instead of linking it.
          const $start = doc.resolve(range.from);
          const embed =
            $start.parent.type.name === "paragraph" &&
            doc.textBetween($start.start(), range.from) === "!" &&
            doc.textBetween(to, $start.end()).trim() === "";
          props
            .run(
              editor
                .chain()
                .focus()
                .deleteRange({ from: embed ? range.from - 1 : range.from, to }),
            )
            .run();
          if (!embed) return;
          const { $from } = editor.state.selection;
          let link: { attrs: Record<string, unknown> } | null = null;
          $from.parent.forEach((child) => {
            if (child.type.name === "wikiLink") link = child;
          });
          if (!link || $from.parent.textContent.trim()) return;
          editor
            .chain()
            .insertContentAt(
              { from: $from.before(), to: $from.after() },
              {
                type: "docEmbed",
                attrs: (link as { attrs: Record<string, unknown> }).attrs,
              },
            )
            .run();
        },
        render: () => {
          let renderer:
            | ReactRenderer<
                SlashMenuHandle,
                SuggestionProps<SlashItem, SlashItem>
              >
            | undefined;
          let unmount: (() => void) | undefined;
          return {
            onStart: (props) => {
              renderer = new ReactRenderer(SlashMenu, {
                className: "z-50",
                props,
                editor: props.editor as Editor,
              });
              unmount = props.mount(renderer.element);
            },
            onUpdate: (props) => renderer?.updateProps(props),
            onKeyDown: ({ event }) => renderer?.ref?.onKeyDown(event) ?? false,
            onExit: () => {
              unmount?.();
              renderer?.destroy();
              renderer = undefined;
            },
          };
        },
      }),
    ];
  },
});
