"use client";

import { Illustration } from "@/components/brand/illustrations";
import { NewNoteButton } from "@/components/notes/new-note-button";
import { Kbd } from "@/components/ui/kbd";

/** The pane beside the notes list (md+) before a note is open: a calm
 * prompt to pick one or start one. */
export function NotesPlaceholder() {
  return (
    <div className="flex flex-1 animate-rise flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <Illustration kind="notes" className="h-32" />
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-extrabold tracking-tight">
          Pick a note, or start fresh
        </h2>
        <p className="text-sm text-balance text-muted-foreground">
          Notes save as you type. Nothing to file, nothing to lose.
        </p>
      </div>
      <NewNoteButton size="lg" />
      <p className="hidden items-center gap-1.5 text-xs text-muted-foreground md:flex">
        <Kbd>Ctrl</Kbd>
        <Kbd>Alt</Kbd>
        <Kbd>N</Kbd>
        new note from anywhere
      </p>
    </div>
  );
}
