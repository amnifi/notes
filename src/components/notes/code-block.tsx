"use client";

import { CodeBlock as TiptapCodeBlock } from "@tiptap/extension-code-block";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import {
  NodeViewContent,
  NodeViewWrapper,
  type ReactNodeViewProps,
  ReactNodeViewRenderer,
  useEditorState,
} from "@tiptap/react";
import {
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  TerminalIcon,
  WrapTextIcon,
} from "lucide-react";
import { type CSSProperties, useState } from "react";
import {
  CodeBlockCopyButton,
  CodeBlockHeader,
} from "@/components/reui/code-block/code-block";
import {
  type CodeBlockLine,
  type CodeBlockThemes,
  type CodeBlockToken,
  highlightCode,
  resolveCodeBlockLanguage,
} from "@/components/reui/code-block/code-block-highlight";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { gutterWidth, parseFence, withLanguage } from "./code-fence";
import { MermaidDiagram } from "./mermaid-diagram";

/** Picker entries; values are the names written after ``` in Markdown. */
const languages: { value: string; label: string }[] = [
  { value: "", label: "Plain text" },
  { value: "bash", label: "Bash" },
  { value: "c", label: "C" },
  { value: "cpp", label: "C++" },
  { value: "csharp", label: "C#" },
  { value: "css", label: "CSS" },
  { value: "diff", label: "Diff" },
  { value: "go", label: "Go" },
  { value: "graphql", label: "GraphQL" },
  { value: "xml", label: "HTML / XML" },
  { value: "ini", label: "INI / TOML" },
  { value: "java", label: "Java" },
  { value: "javascript", label: "JavaScript" },
  { value: "json", label: "JSON" },
  { value: "kotlin", label: "Kotlin" },
  { value: "lua", label: "Lua" },
  { value: "makefile", label: "Makefile" },
  { value: "markdown", label: "Markdown" },
  { value: "mermaid", label: "Mermaid diagram" },
  { value: "php", label: "PHP" },
  { value: "python", label: "Python" },
  { value: "r", label: "R" },
  { value: "ruby", label: "Ruby" },
  { value: "rust", label: "Rust" },
  { value: "scss", label: "SCSS" },
  { value: "shell", label: "Shell session" },
  { value: "sql", label: "SQL" },
  { value: "swift", label: "Swift" },
  { value: "typescript", label: "TypeScript" },
  { value: "yaml", label: "YAML" },
];

/** VS Code's Dark 2026 in both app themes; the block is always dark. */
const themes: CodeBlockThemes = {
  light: "dark-2026",
  dark: "dark-2026",
};

/** Highlighted lines by language and source, shared by every open editor. */
const highlighted = new Map<string, CodeBlockLine[]>();
const highlighting = new Set<string>();
/** Open editors; each one repaints when any highlight finishes. */
const highlightViews = new Set<EditorView>();
const HIGHLIGHT_CACHE_MAX = 200;

const highlightKey = new PluginKey<HighlightState>("codeHighlight");

type HighlightState = {
  decorations: DecorationSet;
  /** Blocks with no highlight yet; the plugin view fetches them. */
  missing: { key: string; language: string; code: string }[];
};

function tokenStyle(token: CodeBlockToken): string | null {
  const style: string[] = [];
  if (token.color) style.push(`--cb-c:${token.color}`);
  if (token.colorDark) style.push(`--cb-cd:${token.colorDark}`);
  if (token.fontStyle === "italic") style.push("font-style:italic");
  if (token.fontStyle === "bold") style.push("font-weight:700");
  if (token.fontStyle === "underline") style.push("text-decoration:underline");
  return style.length ? style.join(";") : null;
}

function tokenDecorations(from: number, to: number, lines: CodeBlockLine[]) {
  const decorations: Decoration[] = [];
  let pos = from;
  for (const line of lines) {
    for (const token of line.tokens) {
      const end = pos + token.content.length;
      if (end > to) return decorations;
      const style = tokenStyle(token);
      if (style) {
        decorations.push(
          Decoration.inline(pos, end, {
            "data-slot": "code-block-token",
            style,
          }),
        );
      }
      pos = end;
    }
    pos += 1; // The newline between lines.
  }
  return decorations;
}

function lineNumber(line: number) {
  const dom = document.createElement("span");
  dom.className = "code-line-number";
  dom.dataset.line = String(line);
  dom.contentEditable = "false";
  dom.setAttribute("aria-hidden", "true");
  return dom;
}

/**
 * A number at the start of each line. Widgets rather than a separate column,
 * so they stay beside the right line when long ones wrap; the digits are a
 * pseudo-element, so they never enter a selection or the document.
 */
function lineDecorations(from: number, code: string) {
  const decorations: Decoration[] = [];
  let pos = from;
  code.split("\n").forEach((text, index) => {
    decorations.push(
      Decoration.widget(pos, () => lineNumber(index + 1), {
        side: -1,
        ignoreSelection: true,
        key: `code-line-${index + 1}`,
        codeLine: true,
      }),
    );
    pos += text.length + 1;
  });
  return decorations;
}

function buildHighlight(
  doc: ProseMirrorNode,
  previous: DecorationSet | null,
): HighlightState {
  const decorations: Decoration[] = [];
  const missing: HighlightState["missing"] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "codeBlock") return !node.isTextblock;
    const code = node.textContent;
    const from = pos + 1;
    const to = pos + node.nodeSize - 1;
    decorations.push(...lineDecorations(from, code));
    const language = resolveCodeBlockLanguage(
      parseFence(node.attrs.language).language,
    );
    if (!language) return false;
    const key = `${language}\u0000${code}`;
    const lines = highlighted.get(key);
    if (lines) {
      decorations.push(...tokenDecorations(from, to, lines));
    } else {
      missing.push({ key, language, code });
      // Keep the last colours while the new ones load, so typing doesn't flash.
      if (previous) {
        decorations.push(...previous.find(from, to, (spec) => !spec.codeLine));
      }
    }
    return false;
  });
  return { decorations: DecorationSet.create(doc, decorations), missing };
}

/** Shiki highlighting (via reui's highlighter) as decorations, so code stays editable. */
const highlightPlugin = new Plugin<HighlightState>({
  key: highlightKey,
  state: {
    init: (_, state) => buildHighlight(state.doc, null),
    apply(tr, value) {
      if (!tr.docChanged && !tr.getMeta(highlightKey)) {
        return value.missing.length ? { ...value, missing: [] } : value;
      }
      return buildHighlight(tr.doc, value.decorations.map(tr.mapping, tr.doc));
    },
  },
  props: {
    decorations: (state) => highlightKey.getState(state)?.decorations,
  },
  view(view) {
    highlightViews.add(view);
    const fetchMissing = () => {
      for (const { key, language, code } of highlightKey.getState(view.state)
        ?.missing ?? []) {
        // Another editor (or a Strict Mode remount) may already be on it; the
        // repaint below reaches every open editor either way.
        if (highlighting.has(key)) continue;
        highlighting.add(key);
        void highlightCode(code, { language, themes })
          .then((lines) => {
            highlighted.delete(key);
            highlighted.set(key, lines);
            if (highlighted.size > HIGHLIGHT_CACHE_MAX) {
              const oldest = highlighted.keys().next().value;
              if (oldest !== undefined) highlighted.delete(oldest);
            }
            for (const open of highlightViews) {
              open.dispatch(open.state.tr.setMeta(highlightKey, true));
            }
          })
          .finally(() => highlighting.delete(key));
      }
    };
    fetchMissing();
    return {
      update: fetchMissing,
      destroy: () => {
        highlightViews.delete(view);
      },
    };
  },
});

/** Code block with Shiki highlighting, a line-number gutter, and a utility header. */
export const CodeBlock = TiptapCodeBlock.extend({
  addNodeView() {
    return ReactNodeViewRenderer(CodeBlockView);
  },
  addProseMirrorPlugins() {
    return [...(this.parent?.() ?? []), highlightPlugin];
  },
  addKeyboardShortcuts() {
    const shortcuts = this.parent?.() ?? {};
    return {
      ...shortcuts,
      // The input rule only fires on ``` + space; Enter should open a block too.
      Enter: (props) => {
        const { empty, $from } = props.editor.state.selection;
        const fence =
          empty &&
          $from.parent.type.name === "paragraph" &&
          $from.parentOffset === $from.parent.content.size
            ? /^```([a-z]+)?$/.exec($from.parent.textContent)
            : null;
        if (fence) {
          return props.editor
            .chain()
            .deleteRange({ from: $from.start(), to: $from.end() })
            .setCodeBlock({ language: fence[1] ?? null })
            .run();
        }
        return shortcuts.Enter?.(props) ?? false;
      },
    };
  },
}).configure({ defaultLanguage: null });

function CodeBlockView(props: ReactNodeViewProps) {
  const fence = parseFence(props.node.attrs.language);
  return fence.language === "mermaid" ? (
    <DiagramView {...props} />
  ) : (
    <CodeView {...props} />
  );
}

/** Picks the fence's language, keeping the rest of its info string. */
function LanguagePicker({
  node,
  updateAttributes,
  editable,
  className,
}: Pick<ReactNodeViewProps, "node" | "updateAttributes"> & {
  editable: boolean;
  className: string;
}) {
  const fence = parseFence(node.attrs.language);
  const language = fence.language === "text" ? "" : fence.language;
  // A language from pasted Markdown (e.g. ```ts) shows as written.
  const label =
    languages.find((entry) => entry.value === language)?.label ?? language;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={!editable}
        aria-label={`Code language: ${label}`}
        className={className}
      >
        <span className="max-w-28 truncate sm:max-w-40">{label}</span>
        {editable ? <ChevronDownIcon className="size-3.5 shrink-0" /> : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-72 w-48">
        <DropdownMenuRadioGroup
          value={language}
          onValueChange={(value: string) =>
            updateAttributes({
              language: withLanguage(node.attrs.language, value),
            })
          }
        >
          {languages.map((entry) => (
            <DropdownMenuRadioItem
              key={entry.value}
              value={entry.value}
              className="min-h-10 md:min-h-8"
            >
              {entry.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * A Mermaid block. Its source stays the node's text, in the hidden `pre`, so
 * Markdown, undo, find and the assistant work as for any code block; the
 * textarea is a draft that reaches the node only through Apply.
 */
function DiagramView({
  node,
  updateAttributes,
  editor,
  getPos,
  deleteNode,
}: ReactNodeViewProps) {
  const editable = useEditorState({
    editor,
    selector: ({ editor }) => editor.isEditable,
  });
  const [focusSource] = useState(() => {
    const pos = getPos();
    const { from } = editor.state.selection;
    return (
      editor.isEditable &&
      node.textContent === "" &&
      pos !== undefined &&
      from > pos &&
      from < pos + node.nodeSize
    );
  });

  function apply(source: string) {
    const pos = getPos();
    if (pos === undefined) return;
    const { tr, schema } = editor.state;
    editor.view.dispatch(
      tr.replaceWith(pos + 1, pos + node.nodeSize - 1, schema.text(source)),
    );
  }

  return (
    <NodeViewWrapper data-slot="mermaid-block" className="mermaid-block">
      <MermaidDiagram
        code={node.textContent}
        editable={editable}
        filename={parseFence(node.attrs.language).filename}
        focusSource={focusSource}
        onApply={apply}
        onDelete={() => {
          deleteNode();
          editor.commands.focus();
        }}
        languagePicker={
          <LanguagePicker
            node={node}
            updateAttributes={updateAttributes}
            editable={editable}
            className="-ms-1.5 flex h-10 min-w-0 items-center gap-1 rounded-md px-1.5 text-xs font-bold tracking-wide text-muted-foreground uppercase transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-default disabled:hover:bg-transparent data-popup-open:bg-muted sm:h-7"
          />
        }
      />
      <pre className="hidden">
        <NodeViewContent<"code"> as="code" className="language-mermaid" />
      </pre>
    </NodeViewWrapper>
  );
}

function CodeView({ node, updateAttributes, editor }: ReactNodeViewProps) {
  const fence = parseFence(node.attrs.language);
  const language = fence.language === "text" ? "" : fence.language;
  const editable = useEditorState({
    editor,
    selector: ({ editor }) => editor.isEditable,
  });
  // A reading choice, not part of the note: it never reaches the Markdown.
  const [wrap, setWrap] = useState(true);
  // A language from pasted Markdown (e.g. ```ts) shows as written.
  const label =
    languages.find((entry) => entry.value === language)?.label ?? language;
  const lines = node.textContent.split("\n").length;

  return (
    // `dark` keeps the block and its header controls dark in both themes.
    <NodeViewWrapper
      data-slot="code-block"
      data-wrap={wrap}
      className="code-block dark"
      style={{ "--code-gutter": `${gutterWidth(lines)}rem` } as CSSProperties}
    >
      <CodeBlockHeader
        contentEditable={false}
        className="min-h-12.5 gap-1 px-2 select-none sm:px-3"
      >
        <TerminalIcon
          aria-hidden="true"
          className="ms-1 size-4 shrink-0 text-(--code-muted)"
        />
        <LanguagePicker
          node={node}
          updateAttributes={updateAttributes}
          editable={editable}
          className="flex h-10 min-w-0 items-center gap-1 rounded-md px-1.5 text-xs font-bold text-foreground transition-colors outline-none hover:bg-foreground/5 focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-default disabled:hover:bg-transparent data-popup-open:bg-foreground/5 sm:h-8 [&_svg]:text-(--code-muted)"
        />
        <div className="ms-auto flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setWrap((value) => !value)}
            aria-pressed={wrap}
            aria-label="Wrap lines"
            title="Wrap lines"
            className="flex size-10 items-center justify-center rounded-md text-(--code-muted) transition-colors outline-none hover:bg-foreground/5 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 aria-pressed:bg-foreground/10 aria-pressed:text-foreground sm:size-8 [&_svg]:size-3.5"
          >
            <WrapTextIcon />
          </button>
          <CodeBlockCopyButton
            value={node.textContent}
            variant="outline"
            size="sm"
            className="h-10 gap-1.5 rounded-md border-(--code-border) bg-transparent px-2 text-xs max-sm:w-10 sm:h-8 sm:px-2.5 dark:bg-transparent"
          >
            <CopyLabel />
          </CodeBlockCopyButton>
        </div>
      </CodeBlockHeader>
      <pre translate="no">
        <NodeViewContent<"code">
          as="code"
          className={language ? `language-${language}` : undefined}
        />
      </pre>
      <div
        contentEditable={false}
        className="flex items-center justify-between gap-3 border-t border-(--code-border) px-4 py-2 text-xs text-(--code-muted) select-none"
      >
        <span className="min-w-0 truncate">{fence.filename ?? label}</span>
        <span className="shrink-0 tabular-nums">
          {lines} {lines === 1 ? "line" : "lines"}
        </span>
      </div>
    </NodeViewWrapper>
  );
}

/** The copy button's face: the parent's `data-copied` swaps icon and word. */
function CopyLabel() {
  return (
    <>
      <CopyIcon className="group-data-copied/button:hidden" />
      <CheckIcon className="hidden group-data-copied/button:block" />
      <span className="hidden sm:inline group-data-copied/button:hidden">
        Copy
      </span>
      <span className="hidden sm:group-data-copied/button:inline">Copied</span>
    </>
  );
}
