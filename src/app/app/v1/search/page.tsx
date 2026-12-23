import { PlusIcon, SearchIcon, XIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { captureNote } from "@/app/app/notes/actions";
import { searchWithFlags } from "@/app/app/v1/search/data";
import { ItemList, ItemListSkeleton } from "@/components/app/item-list";
import { PageHeader } from "@/components/app/page-header";
import { WindowToolbar } from "@/components/app/window-toolbar";
import { Illustration } from "@/components/brand/illustrations";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Kbd } from "@/components/ui/kbd";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Search" };

const filters = [
  { value: "all", label: "All" },
  { value: "note", label: "Notes" },
  { value: "doc", label: "Docs" },
  { value: "shared", label: "Shared" },
  { value: "starred", label: "Pinned" },
] as const;

export default function SearchPage({
  searchParams,
}: PageProps<"/app/v1/search">) {
  return (
    <>
      <WindowToolbar title="Search" />
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 pt-6 sm:px-6 sm:pt-10 md:pt-6 lg:px-8 pb-10">
        <PageHeader
          icon={SearchIcon}
          title="Search"
          description="Find any note or doc by its title or the words inside."
        />
        <Suspense fallback={<SearchSkeleton />}>
          <Results searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function Results({
  searchParams,
}: {
  searchParams: PageProps<"/app/v1/search">["searchParams"];
}) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : "";
  const type = typeof params.type === "string" ? params.type : "all";
  const user = await getCurrentUser();
  const hits = (await searchWithFlags(user.id, q, 50)).filter(
    (hit) =>
      type === "all" ||
      (type === "shared"
        ? hit.shared
        : type === "starred"
          ? hit.starred
          : hit.kind === type),
  );
  const trimmed = q.trim();

  return (
    <>
      <form action="/app/v1/search" className="flex flex-col gap-3">
        <label className="flex h-13 items-center gap-2.5 rounded-full border bg-background pr-2 pl-4 text-muted-foreground transition-[border-color,box-shadow] duration-(--motion-fast) focus-within:border-primary focus-within:shadow-card focus-within:ring-3 focus-within:ring-primary/15">
          <SearchIcon className="size-5 shrink-0 text-primary" />
          <span className="sr-only">Search notes and docs</span>
          <input
            name="q"
            defaultValue={q}
            // biome-ignore lint/a11y/noAutofocus: this page is the search surface.
            autoFocus={!q}
            placeholder="Search notes and docs…"
            autoComplete="off"
            enterKeyHint="search"
            className="min-w-0 flex-1 bg-transparent text-base font-medium text-foreground outline-none placeholder:text-muted-foreground"
          />
          {q ? (
            <Link
              href="/app/v1/search"
              aria-label="Clear search"
              className="grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 md:size-9"
            >
              <XIcon className="size-4" />
            </Link>
          ) : null}
        </label>
        {type !== "all" ? (
          <input type="hidden" name="type" value={type} />
        ) : null}
        <nav
          aria-label="Filter results"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0"
        >
          {filters.map((f) => (
            <Link
              key={f.value}
              href={{
                pathname: "/app/v1/search",
                query: { q, ...(f.value === "all" ? {} : { type: f.value }) },
              }}
              aria-current={type === f.value ? "true" : undefined}
              className={cn(
                "pressable flex h-10 shrink-0 items-center rounded-full border px-4 text-sm font-bold outline-none focus-visible:ring-3 focus-visible:ring-ring/40 md:h-8 md:px-3.5 md:text-xs",
                type === f.value
                  ? "border-primary/30 bg-primary/10 text-primary"
                  : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {f.label}
            </Link>
          ))}
        </nav>
      </form>
      {!trimmed ? (
        <Empty className="animate-rise border border-dashed py-10">
          <EmptyHeader>
            <EmptyMedia>
              <Illustration kind="search" />
            </EmptyMedia>
            <EmptyTitle>Search everything you've written</EmptyTitle>
            <EmptyDescription>
              Titles and text across your notes and docs. Press <Kbd>⌘K</Kbd> or{" "}
              <Kbd>Ctrl K</Kbd> anywhere to search without leaving the page.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <p className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase tabular-nums">
            {hits.length} {hits.length === 1 ? "result" : "results"}
          </p>
          {hits.length ? (
            <ItemList
              items={hits.map((hit) => ({
                kind: hit.kind,
                id: hit.id,
                title: hit.title,
                updatedAt: hit.updatedAt,
                meta: hit.snippet || (hit.team ? "Team doc" : undefined),
                query: trimmed,
                starred: hit.starred,
                trashable: hit.kind === "note",
              }))}
            />
          ) : (
            <Empty className="animate-rise border border-dashed py-8">
              <EmptyHeader>
                <EmptyMedia>
                  <Illustration kind="search" />
                </EmptyMedia>
                <EmptyTitle>No matches for “{trimmed}”</EmptyTitle>
                <EmptyDescription>
                  {type !== "all"
                    ? "Nothing in this filter. Try All, or fewer words."
                    : "Try fewer or different words, or start a note with it."}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
          <form action={createFromSearch.bind(null, trimmed)}>
            <button
              type="submit"
              className="pressable group flex min-h-14 w-full items-center gap-3 rounded-[9px] border border-dashed px-3 text-left text-sm font-bold outline-none hover:border-notes/40 hover:bg-notes/5 focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              <span
                aria-hidden="true"
                className="hue-notes grid size-9 shrink-0 place-items-center rounded-xl bg-hue-soft text-hue"
              >
                <PlusIcon className="size-4" />
              </span>
              <span className="min-w-0 truncate">Create note “{trimmed}”</span>
            </button>
          </form>
        </>
      )}
    </>
  );
}

async function createFromSearch(text: string) {
  "use server";
  const data = new FormData();
  data.set("text", text);
  data.set("kind", "note");
  await captureNote(data);
  redirect("/app/notes");
}

function SearchSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      <Skeleton className="h-13 w-full rounded-full" />
      <div className="flex gap-2">
        {["w-12", "w-16", "w-14", "w-18", "w-16"].map((width, i) => (
          <Skeleton
            // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
            key={i}
            className={cn("h-10 rounded-full md:h-8", width)}
          />
        ))}
      </div>
      <ItemListSkeleton />
    </div>
  );
}
