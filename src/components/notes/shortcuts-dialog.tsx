"use client";

import { Extension } from "@tiptap/react";
import { Fragment, useSyncExternalStore } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { REVISE_ENABLED } from "@/lib/features";

declare module "@tiptap/core" {
  interface Storage {
    editorShortcuts: { onOpen?: () => void };
  }
}

/** Ctrl/⌘ + / opens the list of shortcuts. */
export const EditorShortcuts = Extension.create<{ onOpen?: () => void }>({
  name: "editorShortcuts",

  addOptions() {
    return { onOpen: undefined };
  },

  addStorage() {
    return { onOpen: this.options.onOpen };
  },

  addKeyboardShortcuts() {
    return {
      "Mod-/": () => {
        this.storage.onOpen?.();
        return Boolean(this.storage.onOpen);
      },
    };
  },
});

type Shortcut = { label: string; keys: string[] };

/** `Mod` reads as ⌘ on Apple devices and Ctrl elsewhere. */
const groups: { title: string; items: Shortcut[] }[] = [
  {
    title: "App",
    items: [
      { label: "Search", keys: ["Mod", "K"] },
      { label: "Jump to a page", keys: ["Mod", "O"] },
      { label: "New note named as typed", keys: ["Shift", "Enter"] },
      { label: "New note", keys: ["Mod", "Alt", "N"] },
      { label: "New doc", keys: ["Mod", "Alt", "D"] },
      { label: "Toggle sidebar", keys: ["Mod", "B"] },
      { label: "Toggle Assistant", keys: ["Mod", "J"] },
      { label: "Settings", keys: ["Mod", ","] },
      ...(REVISE_ENABLED
        ? [{ label: "Revise", keys: ["Mod", "Alt", "T"] }]
        : []),
    ],
  },
  {
    title: "Text",
    items: [
      { label: "Bold", keys: ["Mod", "B"] },
      { label: "Italic", keys: ["Mod", "I"] },
      { label: "Strikethrough", keys: ["Mod", "Shift", "S"] },
      { label: "Highlight", keys: ["Mod", "Shift", "H"] },
      { label: "Inline code", keys: ["Mod", "E"] },
      { label: "Line break", keys: ["Shift", "Enter"] },
    ],
  },
  {
    title: "Blocks",
    items: [
      { label: "Text", keys: ["Mod", "Alt", "0"] },
      { label: "Heading 1–6", keys: ["Mod", "Alt", "1–6"] },
      { label: "Bulleted list", keys: ["Mod", "Shift", "8"] },
      { label: "Numbered list", keys: ["Mod", "Shift", "7"] },
      { label: "To-do list", keys: ["Mod", "Shift", "9"] },
      { label: "Quote", keys: ["Mod", "Shift", "B"] },
      { label: "Code block", keys: ["Mod", "Alt", "C"] },
      { label: "Indent list item", keys: ["Tab"] },
      { label: "Outdent list item", keys: ["Shift", "Tab"] },
    ],
  },
  {
    title: "Insert",
    items: [
      { label: "Block menu", keys: ["/"] },
      { label: "Link to a doc", keys: ["[["] },
      { label: "Embed a doc", keys: ["![["] },
      { label: "Inline math", keys: ["$$x$$"] },
      { label: "Callout", keys: ["[!note]", "Space"] },
    ],
  },
  {
    title: "Editing",
    items: [
      { label: "Find", keys: ["Mod", "F"] },
      { label: "Find and replace", keys: ["Mod", "H"] },
      { label: "Undo", keys: ["Mod", "Z"] },
      { label: "Redo", keys: ["Mod", "Shift", "Z"] },
      { label: "Open a #tag or link", keys: ["Mod", "Click"] },
      { label: "This list", keys: ["Mod", "/"] },
    ],
  },
];

const subscribe = () => () => {};
function useApple() {
  return useSyncExternalStore(
    subscribe,
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => false,
  );
}

export function ShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const apple = useApple();
  const name = (key: string) =>
    key === "Mod"
      ? apple
        ? "⌘"
        : "Ctrl"
      : key === "Alt" && apple
        ? "⌥"
        : key === "Shift" && apple
          ? "⇧"
          : key;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85svh] overflow-y-auto overscroll-contain rounded-xl sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>
            Markdown typed as you go works too: <code>#</code> for headings,{" "}
            <code>-</code> for lists, <code>==text==</code> to highlight.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          {groups.map((group) => (
            <section
              key={group.title}
              className="flex flex-col gap-2.5 rounded-[9px] border p-4"
            >
              <h3 className="text-xs font-extrabold tracking-wide text-primary uppercase">
                {group.title}
              </h3>
              <dl className="flex flex-col gap-1.5 text-sm">
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-4"
                  >
                    <dt className="font-semibold text-foreground/80">
                      {item.label}
                    </dt>
                    <dd>
                      <KbdGroup>
                        {item.keys.map((key, index) => (
                          <Fragment key={key}>
                            {index > 0 ? (
                              <span className="text-xs text-muted-foreground">
                                +
                              </span>
                            ) : null}
                            <Kbd>{name(key)}</Kbd>
                          </Fragment>
                        ))}
                      </KbdGroup>
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
