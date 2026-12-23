"use client";

import type { Editor } from "@tiptap/react";
import { SearchIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useFinePointer } from "@/hooks/use-fine-pointer";
import { insertItems, type SlashItem } from "./slash-command";

/** Every block "/" offers, searchable, for those who'd rather point. */
export function InsertMenu({
  editor,
  open,
  onOpenChange,
}: {
  editor: Editor;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const finePointer = useFinePointer();
  const items = insertItems(query);

  function pick(item: SlashItem) {
    onOpenChange(false);
    item.run(editor.chain().focus()).run();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setQuery("");
      }}
    >
      <DialogContent
        // The editor takes focus back, not the button that opened this.
        finalFocus={false}
        className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_auto_minmax(0,1fr)_auto] gap-3 sm:max-w-140"
      >
        <DialogHeader>
          <DialogTitle>Insert a block</DialogTitle>
          <DialogDescription className="sr-only">
            Search for a block and pick it to add it at the cursor.
          </DialogDescription>
        </DialogHeader>
        <label className="flex h-10 items-center gap-2 border-b pb-2">
          <SearchIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />
          <input
            autoFocus={finePointer}
            name="block-search"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || !items[0]) return;
              event.preventDefault();
              pick(items[0]);
            }}
            placeholder="Search blocks…"
            aria-label="Find a block"
            className="h-full min-w-0 flex-1 bg-transparent text-base outline-none md:text-sm"
          />
        </label>
        <div className="-mx-2 grid min-h-0 content-start gap-x-2 gap-y-px overflow-y-auto overscroll-contain px-2 sm:grid-cols-2">
          {items.map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => pick(item)}
              className="flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 py-1 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              <item.icon
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground"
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
          ))}
          {items.length === 0 ? (
            <p className="px-2.5 py-2 text-sm text-muted-foreground">
              No blocks
            </p>
          ) : null}
        </div>
        <DialogFooter className="items-center sm:justify-between">
          <span className="text-xs text-muted-foreground">
            Type / anywhere to open this list
          </span>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
