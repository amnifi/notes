import { FileTextIcon, InboxIcon, Link2Icon } from "lucide-react";
import Link from "next/link";
import { cache } from "react";
import { displayTitle, itemHref } from "@/components/app/item-list";
import { listBacklinks } from "@/lib/links";

/** One query per request: the section and the rail's link share it. */
const backlinksOf = cache(listBacklinks);

/** A line under the contents rail that jumps to the section below the body. */
export async function BacklinksLink({
  userId,
  title,
  selfId,
}: {
  userId: string;
  title: string;
  selfId: string;
}) {
  const links = await backlinksOf(userId, title, selfId);
  if (!links.length) return null;
  return (
    <a
      href="#backlinks"
      className="flex items-center gap-2 border-t pt-3 text-sm font-semibold text-foreground/80 outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 tabular-nums"
    >
      <Link2Icon aria-hidden="true" className="size-4 shrink-0 text-primary" />
      {links.length} {links.length === 1 ? "backlink" : "backlinks"}
    </a>
  );
}

/**
 * Pages that link here with `[[title]]` or embed it, with the linking line.
 * Usually empty, so it streams in with no placeholder.
 */
export async function Backlinks({
  userId,
  title,
  selfId,
}: {
  userId: string;
  title: string;
  selfId: string;
}) {
  const links = await backlinksOf(userId, title, selfId);
  if (!links.length) return null;
  return (
    <section
      id="backlinks"
      aria-labelledby="backlinks-title"
      className="flex scroll-mt-32 flex-col gap-3 border-t pt-6"
    >
      <h2
        id="backlinks-title"
        className="flex items-center gap-2 text-xs font-extrabold tracking-wide text-muted-foreground uppercase"
      >
        <Link2Icon aria-hidden="true" className="size-3.5 text-primary" />
        Linked from
        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-primary tabular-nums">
          {links.length}
        </span>
      </h2>
      <ul className="grid gap-2 sm:grid-cols-2">
        {links.map((link) => {
          const Icon = link.kind === "doc" ? FileTextIcon : InboxIcon;
          return (
            <li key={`${link.kind}:${link.id}`}>
              <Link
                href={itemHref(link)}
                className="flex min-h-14 flex-col justify-center gap-0.5 rounded-[9px] border bg-card px-3.5 py-2.5 text-sm outline-none transition-[border-color,box-shadow] duration-(--motion-fast) hover:border-input hover:shadow-card focus-visible:ring-3 focus-visible:ring-ring/40"
              >
                <span className="flex items-center gap-2 font-bold">
                  <Icon
                    aria-hidden="true"
                    className={
                      link.kind === "doc"
                        ? "size-4 shrink-0 fill-docs/15 text-docs"
                        : "size-4 shrink-0 fill-notes/15 text-notes"
                    }
                  />
                  <span className="truncate">{displayTitle(link.title)}</span>
                </span>
                {link.snippet ? (
                  <span className="truncate text-xs text-muted-foreground">
                    {link.snippet}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
