import { FileTextIcon, StickyNoteIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Icon for a doc (a page) or a note in rows and lists: a bare glyph in its
 * section colour (orange notes, blue docs), never inside a tile. */
export function DocTile({
  kind = "doc",
  className,
}: {
  kind?: "note" | "doc";
  className?: string;
}) {
  const Icon = kind === "note" ? StickyNoteIcon : FileTextIcon;
  return (
    <Icon
      aria-hidden="true"
      className={cn(
        "size-4 shrink-0",
        kind === "note" ? "text-notes" : "text-docs",
        className,
      )}
    />
  );
}
