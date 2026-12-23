import {
  type EditorState,
  Plugin,
  PluginKey,
  TextSelection,
} from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { Extension } from "@tiptap/react";
import { type RefObject, useEffect, useRef } from "react";

/**
 * Ghost text shown after the cursor, until accepted or typed past. `pending`
 * marks the placeholder shown while a suggestion asked for by shortcut loads.
 */
type Suggestion = { pos: number; text: string; pending?: boolean };

export type AiAutocompleteOptions = {
  /** Asked on every pause, so the AI setting can arrive after the editor. */
  enabled: () => boolean;
  /** The note or doc title, sent along as context. */
  title: () => string;
};

const key = new PluginKey<Suggestion | null>("aiAutocomplete");

/** Pause in typing before asking for a suggestion. */
const DELAY_MS = 600;
const BEFORE_CHARS = 2000;
const AFTER_CHARS = 500;
/** Too little of the line typed to guess where it goes. */
const MIN_LINE_CHARS = 3;

/**
 * Ctrl+Space as in VS Code, or Alt+\ (VS Code's inline suggestion trigger,
 * for macOS where Ctrl+Space switches input sources). `code`, since Option+\
 * types « on a Mac.
 */
function isTrigger(event: KeyboardEvent) {
  if (event.metaKey || event.shiftKey) return false;
  if (event.ctrlKey && !event.altKey) return event.code === "Space";
  if (event.altKey && !event.ctrlKey) return event.code === "Backslash";
  return false;
}

/**
 * The text around an empty cursor in prose, or null where a suggestion
 * would be in the way: in code, mid-word, or on a nearly empty line. Asked
 * for by shortcut, only code and the middle of a word are off limits.
 */
function context(state: EditorState, manual: boolean) {
  const { selection, doc } = state;
  if (!selection.empty) return null;
  const $pos = selection.$from;
  const parent = $pos.parent;
  if (!parent.isTextblock || parent.type.spec.code) return null;
  const offset = $pos.parentOffset;
  const lineBefore = parent.textBetween(0, offset, undefined, " ");
  const lineAfter = parent.textBetween(
    offset,
    parent.content.size,
    undefined,
    " ",
  );
  if (manual) {
    if (/^[\p{L}\p{N}]/u.test(lineAfter)) return null;
  } else {
    if (lineBefore.trim().length < MIN_LINE_CHARS) return null;
    if (lineAfter && !/^\s/.test(lineAfter)) return null;
  }
  const pos = selection.from;
  // Positions count nodes as well as characters, so take a little more
  // than needed and trim to length.
  const before = doc
    .textBetween(Math.max(0, pos - BEFORE_CHARS * 2), pos, "\n\n", " ")
    .slice(-BEFORE_CHARS);
  const after = doc
    .textBetween(
      pos,
      Math.min(doc.content.size, pos + AFTER_CHARS * 2),
      "\n\n",
      " ",
    )
    .slice(0, AFTER_CHARS);
  if (!before.trim()) return null;
  return { before, after };
}

/** One line, with the leading space dropped when the text already ends in one. */
function tidy(text: string, before: string): string {
  const line = text.replace(/\r/g, "").split("\n")[0].trimEnd();
  return /\s$/.test(before) ? line.trimStart() : line;
}

async function fetchSuggestion(
  body: { before: string; after: string; title?: string },
  signal: AbortSignal,
): Promise<string | null> {
  const response = await fetch("/api/ai/complete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) return null;
  const json = (await response.json().catch(() => null)) as {
    text?: unknown;
  } | null;
  return typeof json?.text === "string" ? json.text : null;
}

function accept(view: EditorView): boolean {
  const suggestion = key.getState(view.state);
  if (!suggestion || suggestion.pending) return false;
  const end = suggestion.pos + suggestion.text.length;
  const tr = view.state.tr
    .insertText(suggestion.text, suggestion.pos)
    .setMeta(key, null);
  tr.setSelection(TextSelection.create(tr.doc, end));
  view.dispatch(tr.scrollIntoView());
  return true;
}

function dismiss(view: EditorView) {
  view.dispatch(
    view.state.tr.setMeta(key, null).setMeta("addToHistory", false),
  );
}

function ghost(view: EditorView, suggestion: Suggestion): HTMLElement {
  const el = document.createElement("span");
  el.className = "ai-suggestion";
  el.textContent = suggestion.text;
  if (suggestion.pending) return el;
  el.contentEditable = "false";
  // Screen readers would read it as part of the note.
  el.setAttribute("aria-hidden", "true");
  // Phones have no Tab: tapping the suggestion takes it.
  el.addEventListener("mousedown", (event) => {
    event.preventDefault();
    accept(view);
  });
  return el;
}

/**
 * AI autocomplete: after a pause in typing, the rest of the sentence shows
 * in grey after the cursor; Ctrl+Space or Alt+\ asks for one right away.
 * Tab (or a tap on it) takes it, Esc drops it, and typing or moving the
 * cursor makes it go away.
 */
export const AiAutocomplete = Extension.create<AiAutocompleteOptions>({
  name: "aiAutocomplete",
  // Ahead of the list and table keymaps, so Tab takes a suggestion first.
  priority: 1000,

  addOptions() {
    return { enabled: () => false, title: () => "" };
  },

  addProseMirrorPlugins() {
    const options = this.options;
    /** Set by the plugin view: asks for a suggestion now. */
    let trigger: ((view: EditorView) => void) | null = null;
    return [
      new Plugin<Suggestion | null>({
        key,
        state: {
          init: () => null,
          apply(tr, value) {
            const meta = tr.getMeta(key) as Suggestion | null | undefined;
            if (meta !== undefined) return meta;
            return value && !tr.docChanged && !tr.selectionSet ? value : null;
          },
        },
        props: {
          decorations(state) {
            const suggestion = key.getState(state);
            if (!suggestion) return null;
            return DecorationSet.create(state.doc, [
              Decoration.widget(
                suggestion.pos,
                (view) => ghost(view, suggestion),
                {
                  side: 1,
                  key: suggestion.pending ? "pending" : suggestion.text,
                },
              ),
            ]);
          },
          handleKeyDown(view, event) {
            if (isTrigger(event)) {
              if (!options.enabled() || !trigger) return false;
              trigger(view);
              return true;
            }
            if (!key.getState(view.state)) return false;
            const modified =
              event.shiftKey || event.altKey || event.ctrlKey || event.metaKey;
            if (event.key === "Tab" && !modified) return accept(view);
            if (event.key === "Escape") {
              dismiss(view);
              return true;
            }
            return false;
          },
        },
        view() {
          let timer: ReturnType<typeof setTimeout> | undefined;
          let controller: AbortController | undefined;
          const cancel = () => {
            clearTimeout(timer);
            controller?.abort();
            controller = undefined;
          };

          async function run(view: EditorView, manual = false) {
            const { state } = view;
            if (!options.enabled() || !view.editable) return;
            if (!view.hasFocus() || view.composing) return;
            const around = context(state, manual);
            if (!around) return;
            const pos = state.selection.from;
            if (manual) {
              view.dispatch(
                view.state.tr
                  .setMeta(key, { pos, text: "…", pending: true })
                  .setMeta("addToHistory", false),
              );
            }
            const waiting = view.state;
            controller = new AbortController();
            const { signal } = controller;
            const text = await fetchSuggestion(
              { ...around, title: options.title() || undefined },
              signal,
            ).catch(() => null);
            if (signal.aborted) return;
            // Typed on, moved away or dismissed while waiting: it no longer
            // fits.
            if (
              view.state.doc !== waiting.doc ||
              !view.state.selection.eq(waiting.selection) ||
              key.getState(view.state) !== key.getState(waiting)
            ) {
              return;
            }
            const suggestion = text ? tidy(text, around.before) : "";
            // Nothing to show, and no placeholder to take down.
            if (!suggestion.trim() && !manual) return;
            view.dispatch(
              view.state.tr
                .setMeta(
                  key,
                  suggestion.trim() ? { pos, text: suggestion } : null,
                )
                .setMeta("addToHistory", false),
            );
          }

          trigger = (view) => {
            cancel();
            void run(view, true);
          };

          return {
            update(view, prev) {
              if (view.state.doc === prev.doc) {
                if (!view.state.selection.eq(prev.selection)) cancel();
                return;
              }
              cancel();
              if (!options.enabled()) return;
              timer = setTimeout(() => void run(view), DELAY_MS);
            },
            destroy() {
              cancel();
              trigger = null;
            },
          };
        },
      }),
    ];
  },
});

/**
 * Whether autocomplete is on in AI settings (with a model to run it), as a
 * ref for `enabled`. Asked once per editor, so a change in settings shows in
 * the next editor opened.
 */
export function useAutocompleteSetting(active = true): RefObject<boolean> {
  const on = useRef(false);
  useEffect(() => {
    if (!active) return;
    let live = true;
    fetch("/api/ai/status", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { autocomplete?: boolean } | null) => {
        if (live) on.current = !!body?.autocomplete;
      })
      .catch(() => {});
    return () => {
      live = false;
      on.current = false;
    };
  }, [active]);
  return on;
}
