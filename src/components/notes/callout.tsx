"use client";

import { Fragment, type Node as PMNode } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import {
  type Editor,
  InputRule,
  mergeAttributes,
  Node,
  NodeViewContent,
  NodeViewWrapper,
  type ReactNodeViewProps,
  ReactNodeViewRenderer,
} from "@tiptap/react";
import { CheckIcon, ChevronDownIcon, CopyIcon } from "lucide-react";
import { useEffect, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { calloutStyle, calloutTypes } from "@/lib/callout-types";
import { cn } from "@/lib/utils";

export { calloutStyle, calloutTypes };

type Fold = "" | "+" | "-";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    callout: {
      /** Wrap the selected blocks in a callout and put the cursor in its title. */
      setCallout: (attrs?: { type?: string; fold?: Fold }) => ReturnType;
      /**
       * Turn a callout back into plain blocks: the one starting at `pos`, or
       * the one around the cursor.
       */
      unsetCallout: (pos?: number) => ReturnType;
    };
  }
}

/** `[!type]` with an optional fold sign and title, the callout's first line. */
const headerPattern = /^\[!([^\]\s]+)\]([+-]?)[ \t]*(.*)$/;
/** A run of quote lines whose first one opens a callout. */
const calloutStart = /^ {0,3}>[ \t]?\[![^\]\s]+\]/;
const quoteLine = /^ {0,3}>/;

/** Depth of the closest callout around `pos`, or -1. */
function calloutDepth($pos: { depth: number; node: (d: number) => PMNode }) {
  for (let depth = $pos.depth; depth > 0; depth--) {
    if ($pos.node(depth).type.name === "callout") return depth;
  }
  return -1;
}

/** The callout's first line; its text is the title, empty shows the type. */
export const CalloutTitle = Node.create({
  name: "calloutTitle",
  content: "inline*",
  defining: true,
  selectable: false,

  parseHTML() {
    return [{ tag: "div[data-callout-title]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-callout-title": "",
        class: "callout-title",
      }),
      0,
    ];
  },

  renderMarkdown: (node, h) => h.renderChildren(node.content ?? []),
});

/**
 * Obsidian-style callout: `> [!type]± Title` followed by quoted blocks.
 * Types and aliases follow https://obsidian.md/help/callouts; `+`/`-` make it
 * foldable, open or closed by default.
 */
export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "calloutTitle block*",
  defining: true,

  addAttributes() {
    return {
      type: {
        default: "note",
        parseHTML: (element) => element.getAttribute("data-callout") || "note",
        renderHTML: (attrs) => ({ "data-callout": attrs.type }),
      },
      fold: {
        default: "",
        parseHTML: (element) => element.getAttribute("data-callout-fold") ?? "",
        renderHTML: (attrs) =>
          attrs.fold ? { "data-callout-fold": attrs.fold } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-callout]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { class: "callout" }), 0];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutView);
  },

  markdownTokenizer: {
    name: "callout",
    level: "block",
    start: (src) => src.search(/^ {0,3}>[ \t]?\[!/m),
    tokenize: (src, _tokens, lexer) => {
      if (!calloutStart.test(src)) return undefined;
      const lines = src.split("\n");
      let end = 0;
      while (end < lines.length && quoteLine.test(lines[end])) end++;
      const inner = lines
        .slice(0, end)
        .map((line) => line.replace(/^ {0,3}>[ \t]?/, ""));
      const header = headerPattern.exec(inner[0]);
      if (!header) return undefined;
      const raw = lines.slice(0, end).join("\n");
      return {
        type: "callout",
        // Keep the newline that ended the block, as marked's own tokens do.
        raw: end < lines.length ? `${raw}\n` : raw,
        calloutType: header[1],
        fold: header[2],
        titleTokens: lexer.inlineTokens(header[3].trim()),
        tokens: lexer.blockTokens(inner.slice(1).join("\n")),
      };
    },
  },

  parseMarkdown: (token, h) =>
    h.createNode("callout", { type: token.calloutType, fold: token.fold }, [
      h.createNode(
        "calloutTitle",
        undefined,
        h.parseInline(token.titleTokens ?? []),
      ),
      ...(h.parseBlockChildren ?? h.parseChildren)(token.tokens ?? []),
    ]),

  renderMarkdown: (node, h) => {
    const [title, ...body] = node.content ?? [];
    const text = title ? h.renderChildren(title.content ?? []).trim() : "";
    const lines = [
      `> [!${node.attrs?.type ?? "note"}]${node.attrs?.fold ?? ""}${text ? ` ${text}` : ""}`,
    ];
    body.forEach((child, index) => {
      if (index > 0) lines.push(">");
      const rendered =
        h.renderChild?.(child, index) ?? h.renderChildren([child]);
      for (const line of rendered.split("\n")) {
        lines.push(line.trim() === "" ? ">" : `> ${line}`);
      }
    });
    return lines.join("\n");
  },

  addCommands() {
    return {
      setCallout:
        (attrs = {}) =>
        ({ state, tr, dispatch }) => {
          const { $from, $to } = state.selection;
          const range = $from.blockRange($to);
          if (!range) return false;
          const { schema } = state;
          const blocks: PMNode[] = [];
          range.parent.forEach((child, _offset, index) => {
            if (index >= range.startIndex && index < range.endIndex) {
              blocks.push(child);
            }
          });
          // A lone empty line becomes the title spot, not an empty body.
          const body =
            blocks.length === 1 &&
            blocks[0].type.name === "paragraph" &&
            blocks[0].content.size === 0
              ? []
              : blocks;
          const node = schema.nodes.callout.createChecked(
            { type: attrs.type ?? "note", fold: attrs.fold ?? "" },
            [schema.nodes.calloutTitle.create(), ...body],
          );
          if (
            !range.parent.canReplace(
              range.startIndex,
              range.endIndex,
              Fragment.from(node),
            )
          ) {
            return false;
          }
          if (dispatch) {
            tr.replaceWith(range.start, range.end, node);
            tr.setSelection(TextSelection.create(tr.doc, range.start + 2));
          }
          return true;
        },
      unsetCallout:
        (pos) =>
        ({ state, tr, dispatch }) => {
          let start = pos ?? -1;
          if (pos === undefined) {
            const { $from } = state.selection;
            const depth = calloutDepth($from);
            if (depth >= 0) start = $from.before(depth);
          }
          const callout = start >= 0 ? tr.doc.nodeAt(start) : null;
          if (callout?.type.name !== "callout") return false;
          const { schema } = state;
          const nodes: PMNode[] = [];
          const title = callout.firstChild;
          if (title && title.content.size > 0) {
            nodes.push(schema.nodes.paragraph.create(null, title.content));
          }
          callout.forEach((child, _offset, index) => {
            if (index > 0) nodes.push(child);
          });
          if (nodes.length === 0) nodes.push(schema.nodes.paragraph.create());
          if (dispatch) {
            tr.replaceWith(start, start + callout.nodeSize, nodes);
            tr.setSelection(TextSelection.near(tr.doc.resolve(start + 1)));
          }
          return true;
        },
    };
  },

  addKeyboardShortcuts() {
    const inTitle = (editor: Editor) =>
      editor.state.selection.$from.parent.type.name === "calloutTitle";
    return {
      // Enter in the title starts (or moves the rest of the line into) the body.
      Enter: ({ editor }) => {
        if (!inTitle(editor)) return false;
        const { state } = editor;
        const { $from, $to } = state.selection;
        const rest = $to.parent.content.cut($to.parentOffset);
        const after = $from.after();
        const tr = state.tr.delete($from.pos, $from.end());
        const at = tr.mapping.map(after);
        tr.insert(at, state.schema.nodes.paragraph.create(null, rest));
        tr.setSelection(TextSelection.create(tr.doc, at + 1));
        editor.view.dispatch(tr.scrollIntoView());
        return true;
      },
      // Backspace at the very start of the title takes the callout away.
      Backspace: ({ editor }) => {
        const { empty, $from } = editor.state.selection;
        if (!empty || !inTitle(editor) || $from.parentOffset !== 0) {
          return false;
        }
        return editor.commands.unsetCallout();
      },
    };
  },

  addInputRules() {
    return [
      // Typing `[!warning] ` (or `> [!warning] `) at the start of a line.
      new InputRule({
        find: /^\[!([\w-]+)\]([+-]?)\s$/,
        handler: ({ state, range, match, chain }) => {
          const $from = state.doc.resolve(range.from);
          if ($from.parent.type.name !== "paragraph") return null;
          const quoted = $from.node(-1)?.type.name === "blockquote";
          let next = chain().deleteRange(range);
          if (quoted) next = next.lift("blockquote");
          next
            .setCallout({
              type: match[1].toLowerCase(),
              fold: match[2] as Fold,
            })
            .run();
        },
      }),
    ];
  },
});

const actionClass =
  "flex size-10 items-center justify-center rounded-full outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/40 sm:size-7";

/** Whether anything in `node` would show: text, or an image, rule or embed. */
function hasContent(node: PMNode) {
  let found = false;
  node.descendants((child) => {
    if (child.isText || child.isAtom) found = true;
    return !found;
  });
  return found;
}

/**
 * The callout's body as Markdown, without the `>` marks and header line. A
 * callout that is only a title gives the title.
 */
function calloutMarkdown(editor: Editor, callout: PMNode) {
  const body: PMNode[] = [];
  callout.forEach((child, _offset, index) => {
    // Empty lines would come out as `&nbsp;`.
    if (index > 0 && (child.isAtom || hasContent(child))) body.push(child);
  });
  const content =
    body.length > 0
      ? body.map((child) => child.toJSON())
      : [{ type: "paragraph", content: callout.firstChild?.content.toJSON() }];
  return editor.markdown?.serialize({ type: "doc", content }).trim() ?? "";
}

function CopyButton({ node, editor }: { node: PMNode; editor: Editor }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timeout = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(timeout);
  }, [copied]);

  return (
    <button
      type="button"
      // Keep the editor's selection where it is.
      onMouseDown={(event) => event.preventDefault()}
      onClick={async () => {
        const text = calloutMarkdown(editor, node);
        if (await toast.copied(text, "Callout copied")) setCopied(true);
      }}
      data-copied={copied || undefined}
      aria-label={copied ? "Copied" : "Copy callout"}
      title="Copy callout"
      className={cn(
        actionClass,
        "text-muted-foreground transition-[opacity,color,background-color] hover:bg-foreground/5 hover:text-foreground [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/callout:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100 [@media(hover:hover)]:data-copied:opacity-100 [&_svg]:size-4 sm:[&_svg]:size-3.5",
      )}
    >
      {copied ? <CheckIcon /> : <CopyIcon />}
    </button>
  );
}

function CalloutView({
  node,
  updateAttributes,
  editor,
  getPos,
}: ReactNodeViewProps) {
  const type: string = node.attrs.type;
  const fold: Fold = node.attrs.fold;
  const style = calloutStyle(type);
  const Icon = style.icon;
  const [collapsed, setCollapsed] = useState(fold === "-");
  const closed = fold !== "" && collapsed;
  const copyable = hasContent(node);
  const iconClass =
    "flex size-10 items-center justify-center rounded-lg -my-1.5 -ml-2.5 text-(--callout) outline-none sm:-ml-1.5 sm:size-7 sm:my-0 [&_svg]:size-4.5 sm:[&_svg]:size-4";

  return (
    <NodeViewWrapper
      className="callout group/callout"
      data-callout={type}
      data-callout-tone={style.tone}
      data-collapsed={closed ? "" : undefined}
      style={
        {
          "--callout-label": JSON.stringify(style.label),
        } as React.CSSProperties
      }
    >
      <div contentEditable={false} className="select-none">
        {editor.isEditable ? (
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={`Callout type: ${style.label}`}
              title="Change callout type"
              className={cn(
                iconClass,
                "transition-colors hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/40 data-popup-open:bg-foreground/5",
              )}
            >
              <Icon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-80 w-52">
              <DropdownMenuRadioGroup
                value={style.type}
                onValueChange={(value: string) =>
                  updateAttributes({ type: value })
                }
              >
                {calloutTypes.map((entry) => (
                  <DropdownMenuRadioItem
                    key={entry.type}
                    value={entry.type}
                    className="min-h-10 md:min-h-8"
                  >
                    <entry.icon
                      data-callout-tone={entry.tone}
                      className="callout-swatch"
                    />
                    {entry.label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
              <DropdownMenuRadioGroup
                value={fold}
                onValueChange={(value: string) => {
                  updateAttributes({ fold: value });
                  setCollapsed(value === "-");
                }}
              >
                {/* A group label must sit inside its group. */}
                <DropdownMenuLabel>Folding</DropdownMenuLabel>
                <DropdownMenuRadioItem value="" className="min-h-10 md:min-h-8">
                  Not foldable
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem
                  value="+"
                  className="min-h-10 md:min-h-8"
                >
                  Foldable, open
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem
                  value="-"
                  className="min-h-10 md:min-h-8"
                >
                  Foldable, closed
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="min-h-10 md:min-h-8"
                // This callout, not whichever one holds the cursor.
                onClick={() => {
                  const pos = getPos();
                  if (pos !== undefined) {
                    editor.chain().focus().unsetCallout(pos).run();
                  }
                }}
              >
                Remove callout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <span aria-hidden="true" className={iconClass}>
            <Icon />
          </span>
        )}
      </div>
      <NodeViewContent className="callout-body" />
      {copyable || fold ? (
        <div contentEditable={false} className="callout-actions">
          {copyable ? <CopyButton node={node} editor={editor} /> : null}
          {fold ? (
            <button
              type="button"
              // Keep the editor's selection where it is.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => setCollapsed((value) => !value)}
              aria-expanded={!closed}
              aria-label="Fold callout"
              className={cn(
                actionClass,
                "text-(--callout) hover:bg-foreground/5",
              )}
            >
              <ChevronDownIcon
                className={cn(
                  "size-4 transition-transform",
                  closed && "-rotate-90",
                )}
              />
            </button>
          ) : null}
        </div>
      ) : null}
    </NodeViewWrapper>
  );
}
