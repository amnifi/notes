"use client";

import { CheckCheckIcon, ListChecksIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { displayTitle } from "@/components/app/item-list";
import { sectionButtonClass } from "@/components/app/sidebar-section";
import { sidebarRowClass } from "@/components/app/sidebar-styles";
import { TreeDocIcon, TreeFolderIcon } from "@/components/app/tree-icons";
import { useOpenDocs } from "@/components/docs/doc-tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

const rowClass = cn(
  sidebarRowClass,
  "flex w-full min-w-0 items-center pr-11 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40 md:pr-9",
);

/**
 * "Open" at the top of the Docs column: the docs open as
 * tabs, one row each. A row opens its doc; × closes it. Select (or ⌘/Ctrl-
 * click a row) turns rows into checkboxes, Shift-click takes a range, and
 * Close shuts every picked doc at once; Esc leaves selection.
 */
export function OpenDocs({ className }: { className?: string }) {
  const { tabs, activeId, close } = useOpenDocs();
  const [selecting, setSelecting] = useState(false);
  const [chosen, setPicked] = useState<Set<string>>(() => new Set());
  const anchor = useRef<string | null>(null);

  // Without picks whose tab closed elsewhere (the strip, another window).
  const picked = new Set(
    tabs.map((tab) => tab.id).filter((id) => chosen.has(id)),
  );

  if (tabs.length === 0) return null;

  const allPicked = picked.size === tabs.length;

  function stopSelecting() {
    setSelecting(false);
    setPicked(new Set());
    anchor.current = null;
  }

  function pick(id: string, range: boolean) {
    setPicked((prev) => {
      const next = new Set(prev);
      const from = anchor.current
        ? tabs.findIndex((tab) => tab.id === anchor.current)
        : -1;
      if (range && from >= 0) {
        const to = tabs.findIndex((tab) => tab.id === id);
        const [a, b] = from < to ? [from, to] : [to, from];
        for (const tab of tabs.slice(a, b + 1)) next.add(tab.id);
      } else if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
    if (!range) anchor.current = id;
    setSelecting(true);
  }

  function closePicked() {
    close([...picked]);
    stopSelecting();
  }

  return (
    <section
      aria-label="Open docs"
      onKeyDown={(event) => {
        if (event.key === "Escape" && selecting) {
          event.stopPropagation();
          stopSelecting();
        }
      }}
      className={cn("flex flex-col gap-0.5 px-1 py-2", className)}
    >
      <div className="flex min-h-10 items-center gap-1 pl-2.5 md:min-h-7">
        <h3 className="flex flex-1 items-center gap-1.5 text-[0.8125rem] font-bold text-foreground">
          {selecting ? (
            <span aria-live="polite">{picked.size} selected</span>
          ) : (
            <>
              Open
              <span className="font-medium text-muted-foreground tabular-nums">
                {tabs.length}
              </span>
            </>
          )}
        </h3>
        {selecting ? (
          <>
            <button
              type="button"
              onClick={() =>
                setPicked(
                  allPicked ? new Set() : new Set(tabs.map((tab) => tab.id)),
                )
              }
              aria-label={allPicked ? "Select none" : "Select all"}
              title={allPicked ? "Select none" : "Select all"}
              className={sectionButtonClass}
            >
              <CheckCheckIcon />
            </button>
            <button
              type="button"
              onClick={closePicked}
              disabled={picked.size === 0}
              className="h-10 rounded-full px-3 text-xs font-bold text-primary outline-none hover:bg-primary/10 focus-visible:ring-3 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50 md:h-6 md:px-2"
            >
              Close
            </button>
            <button
              type="button"
              onClick={stopSelecting}
              className="h-10 rounded-full px-3 text-xs font-bold text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 md:h-6 md:px-2"
            >
              Done
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setSelecting(true)}
              aria-label="Select open docs"
              title="Select"
              className={sectionButtonClass}
            >
              <ListChecksIcon />
            </button>
            <button
              type="button"
              onClick={() => close(tabs.map((tab) => tab.id))}
              aria-label="Close all open docs"
              title="Close all"
              className={sectionButtonClass}
            >
              <XIcon />
            </button>
          </>
        )}
      </div>
      <ul className="flex flex-col gap-0.5">
        {tabs.map((tab) => {
          const title = displayTitle(tab.title);
          const active = tab.id === activeId;
          const checked = picked.has(tab.id);
          const icon = tab.folder ? <TreeFolderIcon /> : <TreeDocIcon />;
          return (
            <li key={tab.id} className="group/open relative">
              {selecting ? (
                <button
                  type="button"
                  aria-pressed={checked}
                  onClick={(event) => pick(tab.id, event.shiftKey)}
                  data-active={checked ? "" : undefined}
                  className={rowClass}
                >
                  <Checkbox
                    checked={checked}
                    tabIndex={-1}
                    aria-hidden="true"
                    className="pointer-events-none"
                  />
                  <span className="min-w-0 flex-1 truncate">{title}</span>
                </button>
              ) : (
                <Link
                  href={`/app/docs/${tab.id}`}
                  title={title}
                  aria-current={active ? "page" : undefined}
                  data-active={active ? "" : undefined}
                  onClick={(event) => {
                    if (!(event.metaKey || event.ctrlKey || event.shiftKey))
                      return;
                    event.preventDefault();
                    pick(tab.id, event.shiftKey);
                  }}
                  className={rowClass}
                >
                  {icon}
                  <span className="min-w-0 flex-1 truncate">{title}</span>
                </Link>
              )}
              {selecting ? null : (
                <button
                  type="button"
                  onClick={() => close([tab.id])}
                  aria-label={`Close ${title}`}
                  title="Close"
                  className={cn(
                    sectionButtonClass,
                    "absolute top-0 right-0.5 md:top-1 md:right-1.5 md:opacity-0 md:group-hover/open:opacity-100 md:focus-visible:opacity-100",
                    active && "md:opacity-100",
                  )}
                >
                  <XIcon />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
