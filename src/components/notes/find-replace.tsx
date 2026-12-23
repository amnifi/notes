"use client";

import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { type Editor, Extension } from "@tiptap/react";
import {
  CaseSensitiveIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  RegexIcon,
  ReplaceAllIcon,
  ReplaceIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toggle } from "@/components/ui/toggle";
import { cn } from "@/lib/utils";
import { textRuns } from "./text-runs";

type Search = { query: string; caseSensitive: boolean; regex: boolean };
type Match = { from: number; to: number };
type FindState = Search & { matches: Match[]; index: number };

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    findReplace: {
      setSearch: (search: Search) => ReturnType;
      findNext: () => ReturnType;
      findPrevious: () => ReturnType;
      replaceMatch: (text: string) => ReturnType;
      replaceAll: (text: string) => ReturnType;
      clearSearch: () => ReturnType;
    };
  }
  interface Storage {
    findReplace: { onOpen?: (replace: boolean) => void };
  }
}

const key = new PluginKey<FindState>("findReplace");
const empty: FindState = {
  query: "",
  caseSensitive: false,
  regex: false,
  matches: [],
  index: 0,
};

function pattern(search: Search) {
  if (!search.query) return null;
  try {
    return new RegExp(
      search.regex
        ? search.query
        : search.query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      search.caseSensitive ? "gu" : "giu",
    );
  } catch {
    return null;
  }
}

function findAll(doc: PMNode, search: Search) {
  const re = pattern(search);
  if (!re) return [];
  const matches: Match[] = [];
  for (const { text, at } of textRuns(doc)) {
    for (const match of text.matchAll(re)) {
      if (!match[0]) continue;
      const from = at(match.index);
      const last = at(match.index + match[0].length - 1);
      if (from >= 0 && last >= 0) matches.push({ from, to: last + 1 });
    }
  }
  return matches;
}

/** The match at or after `pos`, wrapping to the first. */
function nearest(matches: Match[], pos: number) {
  const index = matches.findIndex((m) => m.from >= pos);
  return Math.max(index, 0);
}

function select(editor: Editor, state: FindState) {
  const match = state.matches[state.index];
  if (!match) return;
  const { view } = editor;
  view.dispatch(
    view.state.tr
      .setSelection(TextSelection.create(view.state.doc, match.from, match.to))
      .scrollIntoView(),
  );
}

function move(
  editor: Editor,
  state: Editor["state"],
  dispatch: boolean,
  step: 1 | -1,
) {
  const find = key.getState(state);
  if (!find?.matches.length) return false;
  if (dispatch) {
    const index =
      (find.index + step + find.matches.length) % find.matches.length;
    // Selecting re-renders the bar; the meta keeps the index in step.
    queueMicrotask(() => {
      editor.view.dispatch(editor.state.tr.setMeta(key, { index }));
      select(editor, { ...find, index });
    });
  }
  return true;
}

/** Find and replace in the doc, with highlighted matches. */
export const FindReplace = Extension.create<{
  onOpen?: (replace: boolean) => void;
}>({
  name: "findReplace",

  addOptions() {
    return { onOpen: undefined };
  },

  addStorage() {
    return { onOpen: this.options.onOpen };
  },

  addCommands() {
    return {
      setSearch:
        (search) =>
        ({ tr, dispatch, state }) => {
          if (dispatch) {
            const matches = findAll(state.doc, search);
            tr.setMeta(key, {
              ...search,
              matches,
              index: nearest(matches, state.selection.from),
            });
          }
          return true;
        },
      findNext:
        () =>
        ({ editor, state, dispatch }) =>
          move(editor, state, Boolean(dispatch), 1),
      findPrevious:
        () =>
        ({ editor, state, dispatch }) =>
          move(editor, state, Boolean(dispatch), -1),
      replaceMatch:
        (text) =>
        ({ editor, state, tr, dispatch }) => {
          const find = key.getState(state);
          const match = find?.matches[find.index];
          if (!find || !match) return false;
          if (dispatch) {
            tr.insertText(text, match.from, match.to);
            // Then select the next match, once this edit has landed.
            const after = tr.mapping.map(match.to);
            queueMicrotask(() => {
              const next = key.getState(editor.state);
              if (!next?.matches.length) return;
              const index = nearest(next.matches, after);
              editor.view.dispatch(editor.state.tr.setMeta(key, { index }));
              select(editor, { ...next, index });
            });
          }
          return true;
        },
      replaceAll:
        (text) =>
        ({ state, tr, dispatch }) => {
          const find = key.getState(state);
          if (!find?.matches.length) return false;
          if (dispatch) {
            // Back to front, so earlier positions stay valid.
            for (const match of [...find.matches].reverse()) {
              tr.insertText(text, match.from, match.to);
            }
          }
          return true;
        },
      clearSearch:
        () =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(key, empty);
          return true;
        },
    };
  },

  addKeyboardShortcuts() {
    const open = (replace: boolean) => () => {
      const onOpen = this.storage.onOpen;
      if (!onOpen) return false;
      onOpen(replace);
      return true;
    };
    return {
      "Mod-f": open(false),
      "Mod-h": open(true),
      "Mod-Alt-f": open(true),
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<FindState>({
        key,
        state: {
          init: () => empty,
          apply(tr, value) {
            const meta = tr.getMeta(key) as Partial<FindState> | undefined;
            let next = meta ? { ...value, ...meta } : value;
            if (tr.docChanged && next.query) {
              const matches = findAll(tr.doc, next);
              next = {
                ...next,
                matches,
                index: Math.min(next.index, Math.max(0, matches.length - 1)),
              };
            }
            return next;
          },
        },
        props: {
          decorations(state) {
            const find = key.getState(state);
            if (!find?.matches.length) return null;
            return DecorationSet.create(
              state.doc,
              find.matches.map((m, i) =>
                Decoration.inline(m.from, m.to, {
                  class:
                    i === find.index
                      ? "find-match find-match-current"
                      : "find-match",
                }),
              ),
            );
          },
        },
      }),
    ];
  },
});

export function findState(editor: Editor) {
  return key.getState(editor.state) ?? empty;
}

/** The bar under the doc header: query, options, counts and replace. */
export function FindBar({
  editor,
  replace: showReplace,
  onReplaceChange,
  onClose,
}: {
  editor: Editor;
  replace: boolean;
  onReplaceChange: (value: boolean) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState(() => {
    const { from, to, empty } = editor.state.selection;
    return empty
      ? ""
      : editor.state.doc.textBetween(from, to, " ").slice(0, 200);
  });
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [regex, setRegex] = useState(false);
  const [replacement, setReplacement] = useState("");
  const [, rerender] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const editable = editor.isEditable;

  useEffect(() => {
    editor.commands.setSearch({ query, caseSensitive, regex });
  }, [editor, query, caseSensitive, regex]);

  // Follow edits and moves made outside the bar, for the count.
  useEffect(() => {
    const update = () => rerender((n) => n + 1);
    editor.on("transaction", update);
    return () => {
      editor.off("transaction", update);
    };
  }, [editor]);

  const close = useEffectEvent(() => {
    editor.commands.clearSearch();
    onClose();
  });
  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
    return () => {
      if (!editor.isDestroyed) editor.commands.clearSearch();
    };
  }, [editor]);

  const find = findState(editor);
  const count = find.matches.length;
  const invalid = Boolean(query) && regex && pattern(find) === null;

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      editor.commands.focus();
    }
  }

  const iconButton = "size-10 shrink-0 text-muted-foreground sm:size-8";

  return (
    <search
      aria-label="Find in doc"
      className="sticky top-[calc(var(--header-height)+--spacing(16))] z-10 md:top-[calc(var(--header-height)+--spacing(20.5))] -mx-2 flex flex-col gap-2 rounded-xl border bg-popover p-2 shadow-float"
    >
      <div className="flex items-center gap-1">
        {editable ? (
          <Button
            variant="ghost"
            size="icon"
            className={iconButton}
            aria-label={showReplace ? "Hide replace" : "Show replace"}
            aria-expanded={showReplace}
            onClick={() => onReplaceChange(!showReplace)}
          >
            <ChevronDownIcon
              className={cn(
                "transition-transform",
                !showReplace && "-rotate-90",
              )}
            />
          </Button>
        ) : null}
        <div className="relative min-w-0 flex-1">
          <Input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              onKeyDown(event);
              if (event.key === "Enter") {
                event.preventDefault();
                if (event.shiftKey) editor.commands.findPrevious();
                else editor.commands.findNext();
              }
            }}
            name="find"
            autoComplete="off"
            spellCheck={false}
            placeholder="Find…"
            aria-label="Find"
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? "find-pattern-error" : undefined}
            className="h-10 pr-16 text-base sm:h-8 sm:text-sm"
          />
          <span
            aria-live="polite"
            className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground tabular-nums"
          >
            {invalid
              ? "Invalid"
              : query
                ? count
                  ? `${find.index + 1}/${count}`
                  : "0/0"
                : ""}
          </span>
          {invalid ? (
            <span id="find-pattern-error" className="sr-only">
              That regular expression isn't valid.
            </span>
          ) : null}
        </div>
        <Toggle
          pressed={caseSensitive}
          onPressedChange={setCaseSensitive}
          className={cn("hidden sm:inline-flex", iconButton)}
          aria-label="Match case"
          title="Match case"
        >
          <CaseSensitiveIcon />
        </Toggle>
        <Toggle
          pressed={regex}
          onPressedChange={setRegex}
          className={cn("hidden sm:inline-flex", iconButton)}
          aria-label="Regular expression"
          title="Regular expression"
        >
          <RegexIcon />
        </Toggle>
        <Button
          variant="ghost"
          size="icon"
          className={iconButton}
          aria-label="Previous match"
          disabled={!count}
          onClick={() => editor.commands.findPrevious()}
        >
          <ChevronUpIcon />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className={iconButton}
          aria-label="Next match"
          disabled={!count}
          onClick={() => editor.commands.findNext()}
        >
          <ChevronDownIcon />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className={iconButton}
          aria-label="Close find"
          onClick={() => {
            close();
            editor.commands.focus();
          }}
        >
          <XIcon />
        </Button>
      </div>
      {editable && showReplace ? (
        <div className="flex items-center gap-1 sm:pl-9">
          <Input
            value={replacement}
            onChange={(event) => setReplacement(event.target.value)}
            onKeyDown={(event) => {
              onKeyDown(event);
              if (event.key === "Enter") {
                event.preventDefault();
                if (event.metaKey || event.ctrlKey) {
                  editor.commands.replaceAll(replacement);
                } else editor.commands.replaceMatch(replacement);
              }
            }}
            name="replace"
            autoComplete="off"
            spellCheck={false}
            placeholder="Replace…"
            aria-label="Replace with"
            className="h-10 min-w-0 flex-1 text-base sm:h-8 sm:text-sm"
          />
          <Button
            variant="ghost"
            size="icon"
            className={iconButton}
            aria-label="Replace"
            title="Replace (Enter)"
            disabled={!count}
            onClick={() => editor.commands.replaceMatch(replacement)}
          >
            <ReplaceIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className={iconButton}
            aria-label="Replace all"
            title="Replace all (Ctrl+Enter)"
            disabled={!count}
            onClick={() => editor.commands.replaceAll(replacement)}
          >
            <ReplaceAllIcon />
          </Button>
        </div>
      ) : null}
    </search>
  );
}
