import { ClockIcon, StarIcon } from "lucide-react";
import Link from "next/link";
import { ItemList, ItemListSkeleton } from "@/components/app/item-list";
import { Illustration } from "@/components/brand/illustrations";
import { HomeGreeting } from "@/components/home/home-greeting";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { listRecentDocs, listStarred } from "@/lib/docs";
import { listNoteRows } from "@/lib/notes";
import { getCurrentUser } from "@/lib/session";
import { getActiveSpace } from "@/lib/space";

/** Rows per Home list before "View all". */
const LIMIT = 6;

/**
 * Home while Revise is hidden: what you pinned, then the notes and docs
 * edited last in the active space. Request-bound, so behind `<Suspense>`.
 */
export async function HomeItems() {
  const [user, space] = await Promise.all([getCurrentUser(), getActiveSpace()]);
  const [starred, notes, docs] = await Promise.all([
    listStarred(user.id),
    listNoteRows(user.id, space, LIMIT),
    listRecentDocs(user.id, space, LIMIT),
  ]);
  const recent = [
    ...notes.map((n) => ({
      kind: "note" as const,
      ...n,
      meta: n.preview || undefined,
    })),
    ...docs.map((d) => ({
      kind: "doc" as const,
      ...d,
      meta: d.path?.length ? d.path.join(" › ") : undefined,
    })),
  ]
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, LIMIT);

  if (starred.length === 0 && recent.length === 0) {
    return (
      <Empty className="animate-rise px-4 py-12 sm:py-16">
        <EmptyHeader>
          <EmptyMedia>
            <Illustration kind="notes" />
          </EmptyMedia>
          <EmptyTitle>Nothing here yet</EmptyTitle>
          <EmptyDescription>
            Notes and docs you pin or edit show up here.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button
            variant="outline"
            size="lg"
            nativeButton={false}
            render={<Link href="/app/notes" />}
          >
            Go to notes
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  return (
    <div className="flex flex-col gap-10">
      {starred.length ? (
        <HomeSection
          title="Pinned"
          icon={<StarIcon className="fill-warning/20 text-warning" />}
          href="/app/v1/starred"
        >
          <ItemList
            items={starred.slice(0, LIMIT).map((item) => ({
              kind: item.kind,
              id: item.id,
              title: item.title,
              updatedAt: item.updatedAt,
              meta: item.path?.length ? item.path.join(" › ") : undefined,
              starred: true,
              trashable: item.kind === "note",
            }))}
          />
        </HomeSection>
      ) : null}
      {recent.length ? (
        <HomeSection
          title="Recent"
          icon={<ClockIcon className="text-muted-foreground" />}
        >
          <ItemList
            items={recent.map((item) => ({
              kind: item.kind,
              id: item.id,
              title: item.title,
              updatedAt: item.updatedAt,
              meta: "meta" in item ? item.meta : undefined,
              trashable: item.kind === "note",
            }))}
          />
        </HomeSection>
      ) : null}
    </div>
  );
}

/** An airy section: a bold heading with a bare coloured glyph and, when
 * there's a page for the whole set, "Show all"; then an open list under a
 * hairline. Recent mixes notes and docs, which no one page lists, so it has
 * no "Show all". */
function HomeSection({
  title,
  icon,
  href,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  href?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2.5">
        <span aria-hidden="true" className="flex [&_svg]:size-4.5">
          {icon}
        </span>
        <h2 className="flex-1 text-[1.0625rem] font-bold tracking-tight">
          {title}
        </h2>
        {href ? (
          <Link
            href={href}
            className="rounded-md px-1 py-1 text-sm font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            Show all
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export function HomeItemsSkeleton() {
  return (
    <div className="flex flex-col gap-10">
      {["pinned", "recent"].map((key) => (
        <div key={key} className="flex flex-col gap-2">
          <Skeleton className="h-6 w-28" />
          <ItemListSkeleton />
        </div>
      ))}
    </div>
  );
}

/** Home's greeting, with the signed-in person's name. */
export async function HomeHero() {
  const { name } = await getCurrentUser();
  return <HomeGreeting name={name} />;
}

export function HomeHeroSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-4 w-36" />
      <Skeleton className="h-9 w-72" />
      <Skeleton className="h-5 w-80 max-w-full" />
      <Skeleton className="mt-4 h-8 w-96 max-w-full" />
    </div>
  );
}
