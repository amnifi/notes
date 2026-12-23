"use client";

import {
  mergeAttributes,
  Node,
  NodeViewWrapper,
  type ReactNodeViewProps,
  ReactNodeViewRenderer,
} from "@tiptap/react";
import {
  CodeIcon,
  ListIcon,
  PlusIcon,
  SlidersHorizontalIcon,
  XIcon,
} from "lucide-react";
import { useState } from "react";
import { parseDocument, stringify } from "yaml";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    frontmatter: {
      /** Add a properties block at the top, unless there is one. */
      insertFrontmatter: () => ReturnType;
    };
  }
}

type Value = string | number | boolean | null | Value[];
type Row = { key: string; value: Value };

/** Keys Obsidian always treats as lists. */
const LIST_KEYS = new Set(["tags", "aliases", "cssclasses"]);

const pattern = /^---[ \t]*\n([\s\S]*?)\n?---[ \t]*(?:\n|$)/;

function readRows(yaml: string): Row[] | null {
  if (!yaml.trim()) return [];
  const parsed = parseDocument(yaml);
  if (parsed.errors.length) return null;
  const data = parsed.toJS();
  if (data === null) return [];
  if (typeof data !== "object" || Array.isArray(data)) return null;
  return Object.entries(data).map(([key, value]) => ({
    key,
    value:
      value instanceof Date
        ? value.toISOString().slice(0, 10)
        : typeof value === "object" && value !== null && !Array.isArray(value)
          ? JSON.stringify(value)
          : (value as Value),
  }));
}

function writeRows(rows: Row[]) {
  const data: Record<string, Value> = {};
  for (const row of rows) if (row.key.trim()) data[row.key.trim()] = row.value;
  return Object.keys(data).length ? stringify(data).trimEnd() : "";
}

function show(value: Value) {
  return Array.isArray(value)
    ? value.join(", ")
    : value === null
      ? ""
      : String(value);
}

/** Typed text back to a value: lists split on commas, numbers and booleans kept. */
function read(key: string, text: string, before: Value): Value {
  if (LIST_KEYS.has(key) || Array.isArray(before)) {
    return text
      .split(",")
      .map((item) => item.trim().replace(/^#/, ""))
      .filter(Boolean);
  }
  if (
    typeof before === "number" &&
    text.trim() &&
    !Number.isNaN(Number(text))
  ) {
    return Number(text);
  }
  if (typeof before === "boolean" && /^(true|false)$/i.test(text.trim())) {
    return text.trim().toLowerCase() === "true";
  }
  return text;
}

/**
 * YAML front matter (Obsidian's "Properties") at the top of the doc, edited
 * as key/value rows or as raw YAML.
 */
export const Frontmatter = Node.create<{ onTagClick?: (tag: string) => void }>({
  name: "frontmatter",
  group: "block",
  atom: true,
  selectable: true,

  addOptions() {
    return { onTagClick: undefined };
  },

  addAttributes() {
    return { yaml: { default: "" } };
  },

  parseHTML() {
    return [
      {
        tag: "div[data-frontmatter]",
        getAttrs: (el) => ({ yaml: el.getAttribute("data-yaml") ?? "" }),
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-frontmatter": "",
        "data-yaml": node.attrs.yaml,
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(FrontmatterView);
  },

  markdownTokenizer: {
    name: "frontmatter",
    level: "block",
    // Never cuts into a paragraph: it only opens the doc.
    start: () => -1,
    // Only as the very first thing in the doc.
    tokenize: (src, tokens) => {
      if (tokens.some((token) => token.type !== "space")) return undefined;
      const match = pattern.exec(src);
      if (!match) return undefined;
      return { type: "frontmatter", raw: match[0], yaml: match[1] };
    },
  },

  parseMarkdown: (token, h) =>
    h.createNode("frontmatter", { yaml: token.yaml }),

  renderMarkdown: (node) => `---\n${(node.attrs?.yaml ?? "").trimEnd()}\n---`,

  addCommands() {
    return {
      insertFrontmatter:
        () =>
        ({ state, tr, dispatch }) => {
          if (state.doc.firstChild?.type.name === this.name) return false;
          if (dispatch) {
            tr.insert(0, this.type.create({ yaml: "tags: []" }));
          }
          return true;
        },
    };
  },
});

function FrontmatterView({
  node,
  updateAttributes,
  editor,
  deleteNode,
  extension,
}: ReactNodeViewProps) {
  const yaml: string = node.attrs.yaml;
  const rows = readRows(yaml);
  const [raw, setRaw] = useState(rows === null);
  const [draft, setDraft] = useState(yaml);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const editable = editor.isEditable;
  const onTagClick = (
    extension.options as { onTagClick?: (tag: string) => void }
  ).onTagClick;

  function save(next: Row[]) {
    updateAttributes({ yaml: writeRows(next) });
  }

  const stop = (event: React.KeyboardEvent) => event.stopPropagation();

  return (
    <NodeViewWrapper className="frontmatter">
      <section
        contentEditable={false}
        aria-label="Properties"
        className="flex flex-col gap-1 rounded-lg border bg-card p-2.5 text-sm"
      >
        <header className="flex items-center gap-2 px-1">
          <span
            aria-hidden="true"
            className="grid size-7 place-items-center rounded-lg bg-tags/12 text-tags"
          >
            <SlidersHorizontalIcon className="size-3.5" />
          </span>
          <span className="flex-1 text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
            Properties
          </span>
          {editable ? (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-10 text-muted-foreground sm:size-7"
                aria-label={raw ? "Edit as rows" : "Edit as YAML"}
                title={raw ? "Edit as rows" : "Edit as YAML"}
                disabled={raw && readRows(draft) === null}
                onClick={() => {
                  if (raw) updateAttributes({ yaml: draft.trimEnd() });
                  else setDraft(yaml);
                  setRaw(!raw);
                }}
              >
                {raw ? <ListIcon /> : <CodeIcon />}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-10 text-muted-foreground sm:size-7"
                aria-label="Remove properties"
                title="Remove properties"
                onClick={() => setConfirmRemove(true)}
              >
                <XIcon />
              </Button>
            </>
          ) : null}
        </header>
        {raw || rows === null ? (
          <textarea
            value={editable ? draft : yaml}
            readOnly={!editable}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() =>
              editable && updateAttributes({ yaml: draft.trimEnd() })
            }
            onKeyDown={stop}
            aria-label="Properties YAML"
            name="properties-yaml"
            autoComplete="off"
            spellCheck={false}
            className="field-sizing-content min-h-20 w-full resize-none rounded-xl border bg-background p-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 sm:text-sm"
          />
        ) : (
          <dl className="flex flex-col">
            {rows.map((row, index) => (
              <PropertyRow
                // biome-ignore lint/suspicious/noArrayIndexKey: property names can repeat while typing; rows are parsed in order
                key={`${index}:${row.key}`}
                row={row}
                editable={editable}
                onTagClick={onTagClick}
                onChange={(next) =>
                  save(rows.map((r, i) => (i === index ? next : r)))
                }
                onRemove={() => save(rows.filter((_, i) => i !== index))}
              />
            ))}
            {rows.length === 0 && !editable ? (
              <p className="px-1 py-1 text-muted-foreground">No properties</p>
            ) : null}
          </dl>
        )}
        {editable && !raw && rows !== null ? (
          <Button
            type="button"
            variant="ghost"
            className="h-10 justify-start text-muted-foreground sm:h-8"
            onClick={() => {
              let name = "property";
              for (let n = 2; rows.some((r) => r.key === name); n++) {
                name = `property${n}`;
              }
              save([...rows, { key: name, value: "" }]);
            }}
          >
            <PlusIcon data-icon="inline-start" />
            Add property
          </Button>
        ) : null}
      </section>
      <ConfirmDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        title="Remove properties?"
        description="All the properties at the top of this page will be removed. With a keyboard, Ctrl+Z brings it back."
        confirmLabel="Remove properties"
        onConfirm={async () => {
          deleteNode();
          editor.commands.focus();
          return undefined;
        }}
      />
    </NodeViewWrapper>
  );
}

function PropertyRow({
  row,
  editable,
  onTagClick,
  onChange,
  onRemove,
}: {
  row: Row;
  editable: boolean;
  onTagClick?: (tag: string) => void;
  onChange: (row: Row) => void;
  onRemove: () => void;
}) {
  const [key, setKey] = useState(row.key);
  const [text, setText] = useState(show(row.value));
  const stop = (event: React.KeyboardEvent) => {
    event.stopPropagation();
    if (event.key === "Enter") (event.target as HTMLInputElement).blur();
  };
  const tags =
    row.key === "tags" && Array.isArray(row.value) ? row.value : null;

  if (!editable) {
    return (
      <div className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-2 px-1 py-1.5 sm:grid-cols-[10rem_minmax(0,1fr)]">
        <dt className="truncate font-semibold text-muted-foreground">
          {row.key}
        </dt>
        <dd className="flex min-w-0 flex-wrap gap-1 break-words">
          {tags
            ? tags.map((tag) => (
                <button
                  key={String(tag)}
                  type="button"
                  className="md-tag"
                  onClick={() => onTagClick?.(String(tag))}
                >
                  #{String(tag)}
                </button>
              ))
            : show(row.value)}
        </dd>
      </div>
    );
  }

  return (
    <div className="group/row grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_auto] items-center gap-1 sm:grid-cols-[10rem_minmax(0,1fr)_auto]">
      <dt>
        <Input
          value={key}
          onChange={(event) => setKey(event.target.value)}
          onBlur={() => key !== row.key && onChange({ ...row, key })}
          onKeyDown={stop}
          aria-label="Property name"
          name="property-name"
          autoComplete="off"
          spellCheck={false}
          className="h-10 border-transparent bg-transparent text-base text-muted-foreground shadow-none sm:h-8 sm:text-sm"
        />
      </dt>
      <dd>
        <Input
          value={text}
          onChange={(event) => setText(event.target.value)}
          onBlur={() => {
            const value = read(row.key, text, row.value);
            if (
              show(value) !== show(row.value) ||
              typeof value !== typeof row.value
            ) {
              onChange({ ...row, value });
            }
          }}
          onKeyDown={stop}
          placeholder={LIST_KEYS.has(row.key) ? "Comma-separated" : "Empty"}
          aria-label={`${row.key} value`}
          name="property-value"
          autoComplete="off"
          spellCheck={false}
          className="h-10 border-transparent bg-transparent text-base shadow-none sm:h-8 sm:text-sm"
        />
      </dd>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-10 text-muted-foreground sm:size-7 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within/row:opacity-100 [@media(hover:hover)]:group-hover/row:opacity-100"
        aria-label={`Remove ${row.key}`}
        onClick={onRemove}
      >
        <XIcon />
      </Button>
    </div>
  );
}
