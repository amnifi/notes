"use client";

import type { SuggestionProps } from "@tiptap/suggestion";
import { useEffect, useId, useImperativeHandle, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { SlashItem } from "./slash-command";

export type SlashMenuHandle = { onKeyDown: (event: KeyboardEvent) => boolean };

export function SlashMenu({
  items,
  command,
  ref,
  label = "Insert block",
  empty = "No blocks",
}: SuggestionProps<SlashItem, SlashItem> & {
  ref?: React.Ref<SlashMenuHandle>;
  /** Names the list for screen readers; the "@" menu has its own. */
  label?: string;
  /** Shown when the filter leaves nothing. */
  empty?: string;
}) {
  const [selected, setSelected] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  // Back to the top whenever the filter changes the list.
  const [seen, setSeen] = useState(items);
  if (seen !== items) {
    setSeen(items);
    setSelected(0);
  }

  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${selected}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  useImperativeHandle(ref, () => ({
    onKeyDown: (event) => {
      if (!items.length) return false;
      if (event.key === "ArrowDown") {
        setSelected((index) => (index + 1) % items.length);
        return true;
      }
      if (event.key === "ArrowUp") {
        setSelected((index) => (index - 1 + items.length) % items.length);
        return true;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        const item = items[selected];
        if (item) command(item);
        return true;
      }
      return false;
    },
  }));

  const current = items[selected];

  return (
    <>
      {/* The editor keeps focus, so the highlighted option is said here. */}
      <output className="sr-only">
        {current
          ? `${current.title}, ${selected + 1} of ${items.length}`
          : empty}
      </output>
      <div
        ref={listRef}
        role="listbox"
        aria-label={label}
        className="flex max-h-80 w-68 flex-col gap-0.5 overflow-y-auto overscroll-contain rounded-[9px] border bg-popover p-1.5 text-popover-foreground shadow-float"
      >
        {items.length ? (
          items.map((item, index) => (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: titles can repeat across groups; the list is rebuilt on every query
              key={`${item.title}-${index}`}
              id={`${listId}-${index}`}
              type="button"
              role="option"
              aria-selected={index === selected}
              data-index={index}
              onMouseEnter={() => setSelected(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => command(item)}
              className={cn(
                "flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 py-1 text-left outline-none",
                index === selected && "bg-muted",
              )}
            >
              <item.icon
                aria-hidden="true"
                className={cn(
                  "size-4 shrink-0 text-muted-foreground",
                  index === selected && "text-primary",
                )}
              />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">
                  {item.title}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {item.description}
                </span>
              </span>
            </button>
          ))
        ) : (
          <p
            aria-hidden="true"
            className="px-2 py-2 text-sm text-muted-foreground"
          >
            {empty}
          </p>
        )}
      </div>
    </>
  );
}
