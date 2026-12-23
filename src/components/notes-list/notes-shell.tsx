"use client";

import { usePathname } from "next/navigation";
import { useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

/**
 * Two panes on md+: the list is the Notes page's second column beside the
 * rail, and ⌘B folds it like the Docs column. Below md only one shows: the
 * list at /app/notes, the editor once a note is open.
 */
export function NotesShell({
  list,
  children,
}: {
  list: React.ReactNode;
  children: React.ReactNode;
}) {
  const open = usePathname() !== "/app/notes";
  const { open: listShown } = useSidebar();
  return (
    // Fills the space under the header exactly; each pane scrolls itself.
    <div className="flex min-h-0 flex-1 md:h-[calc(100svh-var(--header-height))] md:flex-none md:overflow-hidden">
      <aside
        aria-label="Notes"
        className={cn(
          "min-w-0 flex-1 flex-col bg-background md:w-70 md:flex-none md:border-r",
          open ? "hidden" : "flex",
          listShown ? "md:flex" : "md:hidden",
        )}
      >
        {list}
      </aside>
      <section
        aria-label="Note"
        className={cn(
          "min-w-0 flex-1 flex-col md:flex md:overflow-y-auto",
          open ? "flex" : "hidden",
        )}
      >
        {children}
      </section>
    </div>
  );
}
