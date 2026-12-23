import { cn } from "@/lib/utils";

/**
 * One row style for the Docs column's rows (open docs, pinned, shared):
 * airy geometry (30px, 14px text), a soft wash on hover and a soft indigo
 * highlight for the current page. Icons are bare glyphs, never in a tile;
 * callers colour them by kind. 40px tall on phones.
 */
export const sidebarRowClass = cn(
  "h-10 gap-2.5 rounded-lg px-2.5 text-sm font-normal text-sidebar-foreground md:h-7.5",
  "hover:bg-sidebar-hover hover:text-foreground",
  "[&>svg]:size-4 [&>svg]:shrink-0",
  "transition-colors duration-(--motion-fast)",
  "data-active:bg-primary/12 data-active:font-semibold data-active:text-foreground data-active:hover:bg-primary/15",
);

/** A bold group heading above a block of rows (Open, Documents). */
export const sidebarGroupLabelClass =
  "px-2.5 pb-1.5 text-[0.8125rem] font-bold text-foreground";
