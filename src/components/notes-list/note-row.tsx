"use client";

import { format, isSameDay, isSameYear, subDays } from "date-fns";
import Link from "next/link";
import { ItemTile } from "@/components/app/item-list";
import { ItemRow } from "@/components/app/item-menu";
import { CategoryChips } from "@/components/categories/category-picker";
import { useDateFormat } from "@/components/use-date-format";
import type { Category } from "@/lib/category";
import type { DateFormat } from "@/lib/date-format";
import { cn } from "@/lib/utils";

export type NoteListItem = {
  kind: "note" | "doc";
  id: string;
  title: string;
  /** First line of the body, or where a doc sits in the tree. */
  preview: string;
  /** ISO time of the last edit; days are read in the viewer's time zone. */
  updatedAt: string;
  starred: boolean;
  /** The user's categories on it. */
  categories?: Category[];
};

function timeOf(date: Date, now: Date, f: DateFormat) {
  if (isSameDay(date, now)) return format(date, f.time);
  if (isSameDay(date, subDays(now, 1))) return "Yesterday";
  if (date >= subDays(now, 7)) return format(date, "EEE");
  return format(date, isSameYear(date, now) ? f.dayMonth : f.dayMonthYear);
}

/** Card look, inside a `group/view` parent with `data-view="grid"`. */
const gridRow =
  "group-data-[view=grid]/view:flex-col group-data-[view=grid]/view:items-stretch group-data-[view=grid]/view:rounded-[9px] group-data-[view=grid]/view:border group-data-[view=grid]/view:bg-background group-data-[view=grid]/view:pr-0 group-data-[view=grid]/view:hover:bg-sidebar";
const gridLink =
  "group-data-[view=grid]/view:min-h-40 group-data-[view=grid]/view:flex-col group-data-[view=grid]/view:items-start group-data-[view=grid]/view:gap-2.5 group-data-[view=grid]/view:p-4";
const inGrid = "hidden group-data-[view=grid]/view:block";
const inList = "group-data-[view=grid]/view:hidden";

/**
 * A note or doc with its title and a line of its body; a card with a few
 * lines of it when the parent view is set to cards. `clock` shows the time
 * of day instead of a relative date, for lists already split by day.
 */
export function NoteRow({
  item: n,
  pathname,
  now,
  clock = false,
}: {
  item: NoteListItem;
  pathname: string;
  now: Date | null;
  clock?: boolean;
}) {
  const f = useDateFormat();
  const href = `/app/${n.kind === "note" ? "notes" : "docs"}/${n.id}`;
  const active = pathname === href;
  const title = n.title === "untitled" ? "Untitled" : n.title;
  const date = new Date(n.updatedAt);
  const when = now
    ? clock
      ? format(date, f.time)
      : timeOf(date, now, f)
    : null;
  return (
    // The menu stays visible on touch screens; with a mouse it waits for
    // hover or focus so the list reads clean. Right-click opens it too.
    <ItemRow
      kind={n.kind}
      id={n.id}
      title={title}
      href={href}
      starred={n.starred}
      trashable={n.kind === "note"}
      className={cn(
        "group/row relative flex items-center gap-1 rounded-lg pr-1 transition-colors duration-(--motion-fast) ease-out has-[a:focus-visible]:bg-muted in-data-popup-open:bg-muted md:rounded-[7px]",
        active
          ? "bg-primary/10 group-data-[view=grid]/view:border-primary/40 group-data-[view=grid]/view:bg-primary/5"
          : "hover:bg-sidebar active:bg-muted",
        gridRow,
      )}
      menuClassName="transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within/row:opacity-100 [@media(hover:hover)]:group-hover/row:opacity-100 [@media(hover:hover)]:data-popup-open:opacity-100 group-data-[view=grid]/view:absolute group-data-[view=grid]/view:top-3 group-data-[view=grid]/view:right-2"
    >
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2.5 pl-3 outline-none md:min-h-0 md:gap-2 md:py-2 md:pl-2.5",
          gridLink,
        )}
      >
        {/* Desktop lists read as plain rows, like Apple Notes. */}
        <ItemTile
          kind={n.kind}
          className="md:hidden group-data-[view=grid]/view:grid"
        />
        <span className="flex w-full min-w-0 flex-1 flex-col">
          <span
            className={cn(
              "truncate text-sm font-semibold group-data-[view=grid]/view:line-clamp-2 group-data-[view=grid]/view:text-[0.875rem] group-data-[view=grid]/view:whitespace-normal md:text-[0.8125rem]",
              active ? "text-primary" : "text-foreground",
            )}
          >
            {title}
          </span>
          <span
            className={cn(
              "truncate text-xs text-muted-foreground md:text-[0.6875rem]",
              inList,
            )}
          >
            {when ? (
              <span className="mr-2 font-medium tabular-nums">{when}</span>
            ) : null}
            {n.preview || "No additional text"}
          </span>
          <span
            className={cn(
              "mt-1 hidden text-xs leading-relaxed text-muted-foreground group-data-[view=grid]/view:line-clamp-3",
            )}
          >
            {n.preview || "No additional text"}
          </span>
          {n.categories?.length ? (
            <CategoryChips
              categories={n.categories}
              size="sm"
              className="mt-1 flex-nowrap overflow-hidden group-data-[view=grid]/view:mt-2"
            />
          ) : null}
          {when ? (
            <span
              className={cn(
                "mt-auto pt-2 text-xs font-medium text-muted-foreground tabular-nums",
                inGrid,
              )}
            >
              {when}
            </span>
          ) : null}
        </span>
      </Link>
    </ItemRow>
  );
}
