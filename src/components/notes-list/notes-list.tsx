"use client";

import { format, isSameDay, isSameYear, subDays } from "date-fns";
import {
  ArrowDownWideNarrowIcon,
  ArrowUpNarrowWideIcon,
  PinIcon,
  SearchIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import { tagsItem } from "@/components/app/nav-config";
import { Illustration } from "@/components/brand/illustrations";
import {
  CategoryFilter,
  useCategoryFilter,
} from "@/components/categories/category-filter";
import { NewNoteButton } from "@/components/notes/new-note-button";
import { useNow } from "@/components/reminders/use-now";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { type NoteListItem, NoteRow } from "./note-row";

export type { NoteListItem } from "./note-row";

function groupOf(date: Date, now: Date) {
  if (isSameDay(date, now)) return "Today";
  if (isSameDay(date, subDays(now, 1))) return "Yesterday";
  if (date >= subDays(now, 7)) return "Previous 7 days";
  if (date >= subDays(now, 30)) return "Previous 30 days";
  return format(date, isSameYear(date, now) ? "MMMM" : "MMMM yyyy");
}

const PINNED = "Pinned";

/**
 * Pinned first, then day-grouped rows, each with its title and a line of
 * its body, like a phone notes app: the Notes list beside the editor.
 */
export function NotesList({ notes }: { notes: NoteListItem[] }) {
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [oldestFirst, setOldestFirst] = useState(false);
  const filter = useCategoryFilter(notes, "notes");
  const { matches } = filter;
  // Null on the server and while hydrating: rows show without day headers
  // or times until the browser's clock (and time zone) is known.
  const now = useNow();

  const { ordered, groups } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const shown = notes.filter(
      (n) =>
        matches(n) &&
        (!q ||
          n.title.toLowerCase().includes(q) ||
          n.preview.toLowerCase().includes(q)),
    );
    const ordered = oldestFirst ? [...shown].reverse() : shown;
    const pinned = ordered.filter((n) => n.starred);
    const out: { label: string; items: NoteListItem[] }[] = pinned.length
      ? [{ label: PINNED, items: pinned }]
      : [];
    for (const n of ordered) {
      if (n.starred) continue;
      const label = now ? groupOf(new Date(n.updatedAt), now) : "";
      const last = out[out.length - 1];
      if (last && last.label === label) last.items.push(n);
      else out.push({ label, items: [n] });
    }
    return { ordered, groups: out };
  }, [notes, query, oldestFirst, now, matches]);

  const sortLabel = oldestFirst ? "Oldest first" : "Newest first";
  const SortIcon = oldestFirst
    ? ArrowUpNarrowWideIcon
    : ArrowDownWideNarrowIcon;

  return (
    <>
      <div className="flex h-14 flex-none items-center gap-2 px-4 sm:px-6 md:h-10.5 md:gap-1.5 md:border-b md:px-3">
        <h1 className="text-[0.9375rem] font-bold tracking-tight max-md:text-[1.75rem]">
          Notes
        </h1>
        <span className="text-xs text-muted-foreground tabular-nums max-md:rounded-full max-md:bg-muted max-md:px-2 max-md:py-0.5 md:text-[0.6875rem]">
          {notes.length}
        </span>
        <div className="ml-auto flex items-center">
          <NewNoteButton iconOnly className="hidden md:inline-flex" />
        </div>
      </div>
      <div className="flex items-center gap-2 px-3 pb-2 md:gap-1 md:px-2.5 md:pt-2">
        <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full border bg-background px-3.5 text-muted-foreground transition-[box-shadow,border-color] duration-(--motion-base) focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/25 md:h-7 md:gap-1.5 md:rounded-[6px] md:bg-sidebar md:px-2">
          <SearchIcon
            className="size-4 shrink-0 md:size-3.5"
            aria-hidden="true"
          />
          <span className="sr-only">Filter notes</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            name="filter"
            autoComplete="off"
            spellCheck={false}
            placeholder="Filter notes…"
            className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground sm:text-sm md:text-xs"
          />
        </label>
        <CategoryFilter {...filter} />
        <Link
          href={tagsItem.href}
          aria-label={tagsItem.label}
          title={tagsItem.label}
          className="grid size-11 shrink-0 place-items-center rounded-md text-tags outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/40 md:size-7"
        >
          <tagsItem.icon aria-hidden="true" className="size-4" />
        </Link>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setOldestFirst((v) => !v)}
          aria-pressed={oldestFirst}
          aria-label={`Sort: ${sortLabel.toLowerCase()}`}
          title={sortLabel}
          className="size-11 shrink-0 text-muted-foreground md:size-7"
        >
          <SortIcon />
        </Button>
      </div>
      <div
        data-view="list"
        className={cn(
          // Phones: room for the stacked new-note and assistant buttons, so
          // the last row's menu can scroll clear of them.
          "group/view min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-24 md:px-1.5 md:pb-4",
        )}
      >
        {ordered.length === 0 ? (
          <div className="flex animate-rise flex-col items-center gap-3 px-4 py-12 text-center">
            <Illustration kind={notes.length ? "search" : "notes"} />
            <p className="text-base font-semibold tracking-tight">
              {notes.length ? "No matches" : "A blank page, waiting"}
            </p>
            <p className="max-w-xs text-sm text-balance text-muted-foreground">
              {notes.length
                ? "No notes match your filter. Try other words."
                : "Write the first thing on your mind. It saves as you type."}
            </p>
            {notes.length ? (
              query ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setQuery("")}
                >
                  Clear search
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => filter.onChange(null)}
                >
                  Show all notes
                </Button>
              )
            ) : (
              <NewNoteButton className="mt-1" />
            )}
          </div>
        ) : (
          groups.map((g) => (
            <section key={g.label || "all"} aria-label={g.label || undefined}>
              {/* Pinned while its rows scroll by, like a mail client. */}
              <h2
                hidden={!g.label}
                className="sticky top-0 z-10 flex items-center gap-1.5 bg-background px-3 pt-4 pb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase md:px-2.5 md:pt-2.5 md:pb-1 md:text-[0.625rem]"
              >
                {g.label === PINNED ? (
                  <PinIcon
                    aria-hidden="true"
                    className="size-3 text-muted-foreground"
                  />
                ) : null}
                {g.label}
              </h2>
              <ul className="flex flex-col gap-0.5 group-data-[view=grid]/view:grid group-data-[view=grid]/view:grid-cols-2 group-data-[view=grid]/view:gap-2 sm:group-data-[view=grid]/view:grid-cols-3 md:group-data-[view=grid]/view:grid-cols-1 md:group-data-[view=grid]/view:gap-2.5 group-data-[view=grid]/view:px-1">
                {g.items.map((n) => (
                  <NoteRow
                    key={`${n.kind}:${n.id}`}
                    item={n}
                    pathname={pathname}
                    now={now}
                  />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </>
  );
}

export function NotesListSkeleton() {
  return (
    <div className="flex flex-col" aria-hidden="true">
      <div className="flex h-14 items-center gap-2 px-4 sm:px-6 md:h-10.5 md:border-b md:px-3">
        <Skeleton className="h-4 w-16 max-md:hidden" />
        <Skeleton className="h-4 w-6 rounded-full" />
        <Skeleton className="ml-auto h-9 w-21 rounded-full md:h-6 md:w-16 md:rounded-[6px]" />
      </div>
      <div className="flex gap-2 px-3 pb-2 md:gap-1 md:px-2.5 md:pt-2">
        <Skeleton className="h-11 flex-1 rounded-full md:h-7 md:rounded-[6px]" />
        <Skeleton className="size-11 rounded-full md:size-7 md:rounded-[6px]" />
      </div>
      <Skeleton className="mx-5 mt-4 mb-2 h-3 w-16 md:mt-2.5" />
      {["w-2/3", "w-1/2", "w-3/4", "w-3/5", "w-2/5"].map((width) => (
        <div
          key={width}
          className="mx-2 flex min-h-16 items-center gap-3 px-3 md:min-h-12 md:px-2.5"
        >
          <Skeleton className="size-9 shrink-0 rounded-xl md:hidden" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton className={cn("h-3.5", width)} />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
