import { formatDistanceToNowStrict } from "date-fns";
import { FileTextIcon, StickyNoteIcon } from "lucide-react";
import Link from "next/link";
import { Highlight } from "@/components/app/highlight";
import { ItemRow } from "@/components/app/item-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type Item = {
  kind: "note" | "doc";
  id: string;
  title: string;
  updatedAt: Date;
  /** Small secondary text, e.g. "Can edit", a path or a snippet. */
  meta?: string;
  /** Highlights this text inside the title and meta. */
  query?: string;
  starred?: boolean;
  /** Offer "Move to Trash" in the row menu (items the caller owns). */
  trashable?: boolean;
};

export function itemHref(item: Pick<Item, "kind" | "id">) {
  return `/app/${item.kind === "note" ? "notes" : "docs"}/${item.id}`;
}

export function displayTitle(title: string) {
  return !title || title === "untitled" ? "Untitled" : title;
}

/** The kind's icon as a bare glyph in its section colour: an orange sticky
 * note for notes, a blue page for docs. Never inside a tile. */
export function ItemTile({
  kind,
  className,
}: {
  kind: "note" | "doc";
  className?: string;
}) {
  const Icon = kind === "note" ? StickyNoteIcon : FileTextIcon;
  return (
    <Icon
      aria-hidden="true"
      className={cn(
        "size-4.5 shrink-0 md:size-4",
        kind === "note" ? "text-notes" : "text-docs",
        className,
      )}
    />
  );
}

/** Grid mode, inside an `AdaptiveView`: a Finder-style icon view (a big
 * bare glyph, the name under it), no cards or borders. */
const gridList =
  "group-data-[view=grid]/view:grid group-data-[view=grid]/view:gap-x-2 group-data-[view=grid]/view:gap-y-4 group-data-[view=grid]/view:divide-y-0 group-data-[view=grid]/view:border-0 group-data-[view=grid]/view:grid-cols-2 sm:group-data-[view=grid]/view:grid-cols-3 lg:group-data-[view=grid]/view:grid-cols-4 xl:group-data-[view=grid]/view:grid-cols-5 group-data-[view=grid]/view:overflow-visible";
const gridRow =
  "group-data-[view=grid]/view:rounded-xl group-data-[view=grid]/view:pr-0";

/** Rows linking to notes and docs, newest first as given. Inside an
 * `AdaptiveView` they turn into an icon grid when you pick the grid. */
export function ItemList({
  items,
  className,
}: {
  items: Item[];
  className?: string;
}) {
  return (
    <ul
      className={cn(
        "flex animate-rise flex-col divide-y divide-border border-y",
        gridList,
        className,
      )}
    >
      {items.map((item) => {
        const title = displayTitle(item.title);
        return (
          <ItemRow
            key={`${item.kind}-${item.id}`}
            kind={item.kind}
            id={item.id}
            title={title}
            href={itemHref(item)}
            starred={item.starred ?? false}
            trashable={item.trashable}
            menuClassName="group-data-[view=grid]/view:absolute group-data-[view=grid]/view:top-2 group-data-[view=grid]/view:right-2 md:group-data-[view=grid]/view:opacity-0 md:group-data-[view=grid]/view:group-hover/card:opacity-100 md:group-data-[view=grid]/view:focus-visible:opacity-100 md:group-data-[view=grid]/view:data-popup-open:opacity-100"
            className={cn(
              "group/card relative flex items-center pr-1 transition-colors duration-(--motion-fast) ease-out hover:bg-sidebar-hover/60 active:bg-muted has-focus-visible:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring/50 has-focus-visible:ring-inset in-data-popup-open:bg-muted/60",
              gridRow,
            )}
          >
            <ItemLink item={item} title={title} />
          </ItemRow>
        );
      })}
    </ul>
  );
}

/** The clickable part of an item row: kind icon, title, meta and age. */
function ItemLink({ item, title }: { item: Item; title: string }) {
  return (
    <Link
      href={itemHref(item)}
      className="flex min-h-16 min-w-0 flex-1 items-center gap-3.5 px-1 py-2.5 outline-none md:min-h-13 md:gap-3 md:px-2 md:py-2 group-data-[view=grid]/view:flex-col group-data-[view=grid]/view:items-center group-data-[view=grid]/view:gap-2 group-data-[view=grid]/view:px-2 group-data-[view=grid]/view:pt-4 group-data-[view=grid]/view:pb-3 group-data-[view=grid]/view:text-center"
    >
      <ItemTile
        kind={item.kind}
        className="group-data-[view=grid]/view:size-14"
      />
      <span className="min-w-0 flex-1 group-data-[view=grid]/view:w-full">
        <span className="block truncate text-[0.9375rem] font-medium md:text-sm group-data-[view=grid]/view:line-clamp-2 group-data-[view=grid]/view:whitespace-normal">
          <Highlight text={title} query={item.query ?? ""} />
        </span>
        {item.meta ? (
          <span className="mt-0.5 block truncate text-[0.8125rem] text-muted-foreground group-data-[view=grid]/view:mt-1 group-data-[view=grid]/view:text-xs">
            <Highlight text={item.meta} query={item.query ?? ""} />
          </span>
        ) : null}
      </span>
      <time
        dateTime={item.updatedAt.toISOString()}
        className="hidden shrink-0 text-xs text-muted-foreground sm:block group-data-[view=grid]/view:block"
      >
        {formatDistanceToNowStrict(item.updatedAt, { addSuffix: true })}
      </time>
    </Link>
  );
}

export function ItemListSkeleton() {
  return (
    <ul className="flex flex-col divide-y divide-border border-y">
      {["a", "b", "c", "d"].map((key) => (
        <li
          key={key}
          className="flex min-h-16 items-center gap-3.5 px-1 py-2 md:min-h-13 md:px-2"
        >
          <Skeleton className="size-4.5 rounded-[5px] md:size-4" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-3 w-16" />
        </li>
      ))}
    </ul>
  );
}
