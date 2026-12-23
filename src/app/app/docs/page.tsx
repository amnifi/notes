import { formatDistanceToNowStrict } from "date-fns";
import { inArray } from "drizzle-orm";
import { FilesIcon, FolderPlusIcon, PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { addFolder, createRootDoc } from "@/app/app/docs/actions";
import {
  hueClass,
  pinnedItem,
  sharedItem,
  tagsItem,
} from "@/components/app/nav-config";
import { PageHeader } from "@/components/app/page-header";
import { WindowToolbar } from "@/components/app/window-toolbar";
import { Illustration } from "@/components/brand/illustrations";
import { DocCardList } from "@/components/docs/doc-cards";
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
import { db } from "@/db";
import { doc as docTable } from "@/db/schema";
import { categoriesOf } from "@/lib/categories";
import { listChildren, listDocTree } from "@/lib/docs";
import { getCurrentUser } from "@/lib/session";
import { getActiveSpace } from "@/lib/space";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Docs" };

/**
 * Docs. On desktop the tree in the Docs column is how you find a doc, so the
 * page itself just invites you to pick one or start one. Phones have no
 * column: they get Pinned, Shared and Tags as links, then the top level as
 * rows, and drill into folders.
 */
export default function DocsPage() {
  return (
    <>
      <WindowToolbar title="Docs" />
      <DesktopPrompt />
      <div className="flex w-full flex-col gap-6 px-4 pt-6 pb-10 sm:px-6 md:hidden">
        <PageHeader
          icon={FilesIcon}
          hue="docs"
          title="Docs"
          actions={<NewButtons />}
        />
        <LibraryLinks />
        <Suspense fallback={<ListSkeleton />}>
          <DocList />
        </Suspense>
      </div>
    </>
  );
}

function NewButtons() {
  return (
    <>
      <form action={addFolder.bind(null, null)}>
        <Button type="submit" size="lg" variant="outline">
          <FolderPlusIcon data-icon="inline-start" />
          New folder
        </Button>
      </form>
      <form action={createRootDoc}>
        <Button type="submit" size="lg">
          <PlusIcon data-icon="inline-start" />
          New doc
        </Button>
      </form>
    </>
  );
}

/** Phones: the Docs column's filters, as links to their pages. */
function LibraryLinks() {
  return (
    <nav
      aria-label="Library"
      className="-my-2 flex flex-wrap items-center gap-x-5 text-[0.9375rem] font-medium"
    >
      {[pinnedItem, sharedItem, tagsItem].map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={cn(
            "flex h-10 items-center gap-1.5 text-foreground outline-none focus-visible:underline [&_svg]:size-4.5 [&_svg]:text-hue",
            hueClass[item.hue ?? "primary"],
          )}
        >
          <item.icon aria-hidden="true" />
          {item.shortLabel ?? item.label}
        </Link>
      ))}
    </nav>
  );
}

/** Desktop: the Docs column holds the tree; this pane points at it. */
function DesktopPrompt() {
  return (
    <div className="hidden flex-1 animate-rise flex-col items-center justify-center gap-4 px-6 py-16 text-center md:flex">
      <Illustration kind="docs" className="h-32" />
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-bold tracking-tight">
          Pick a doc, or start one
        </h1>
        <p className="max-w-sm text-sm text-balance text-muted-foreground">
          Your docs and folders are in the tree beside this page. Drag them to
          nest or reorder.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <NewButtons />
      </div>
    </div>
  );
}

async function DocList() {
  const user = await getCurrentUser();
  const space = await getActiveSpace();
  const docs = await listChildren(user.id, space, null);

  if (!docs.length) {
    return (
      <Empty className="animate-rise px-4 py-12 sm:py-16">
        <EmptyHeader>
          <EmptyMedia>
            <Illustration kind="docs" />
          </EmptyMedia>
          <EmptyTitle>No docs yet</EmptyTitle>
          <EmptyDescription>
            Start a doc for a topic that keeps coming back, or turn a note into
            one.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <form action={createRootDoc}>
            <Button type="submit" size="lg">
              <PlusIcon data-icon="inline-start" />
              Create a doc
            </Button>
          </form>
        </EmptyContent>
      </Empty>
    );
  }

  const tree = await listDocTree(user.id, space);
  const childCount = new Map<string, number>();
  for (const node of tree) {
    if (node.parentId) {
      childCount.set(node.parentId, (childCount.get(node.parentId) ?? 0) + 1);
    }
  }
  const times = await db
    .select({ id: docTable.id, updatedAt: docTable.updatedAt })
    .from(docTable)
    .where(
      inArray(
        docTable.id,
        docs.map((d) => d.id),
      ),
    );
  const updated = new Map(times.map((row) => [row.id, row.updatedAt]));
  const categories = await categoriesOf(
    user.id,
    "doc",
    docs.map((d) => d.id),
  );

  return (
    <DocCardList
      variant="top"
      items={docs.map((doc) => {
        const subs = childCount.get(doc.id) ?? 0;
        const at = updated.get(doc.id);
        return {
          id: doc.id,
          title: doc.title,
          folder: doc.folder,
          meta:
            (doc.folder
              ? subs
                ? `${subs} ${subs === 1 ? "item" : "items"}`
                : "Empty folder"
              : subs
                ? `${subs} sub-${subs === 1 ? "doc" : "docs"}`
                : "No sub-docs") +
            (at
              ? ` · ${formatDistanceToNowStrict(at, { addSuffix: true })}`
              : ""),
          categories: categories.get(doc.id) ?? [],
        };
      })}
    />
  );
}

function ListSkeleton() {
  return (
    <ul className="flex flex-col divide-y divide-border border-y">
      {["a", "b", "c", "d"].map((key) => (
        <li key={key} className="flex min-h-16 items-center gap-3.5 px-1 py-2">
          <Skeleton className="size-5 rounded-[5px]" />
          <Skeleton className="h-4 flex-1" />
        </li>
      ))}
    </ul>
  );
}
