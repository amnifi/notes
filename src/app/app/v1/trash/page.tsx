import { formatDistanceToNowStrict } from "date-fns";
import { FilesIcon, NotebookPenIcon, Trash2Icon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { displayTitle, ItemListSkeleton } from "@/components/app/item-list";
import { PageHeader } from "@/components/app/page-header";
import { EmptyTrashButton, TrashRow } from "@/components/app/trash-actions";
import { WindowToolbar } from "@/components/app/window-toolbar";
import { Illustration } from "@/components/brand/illustrations";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { listTrash } from "@/lib/docs";
import { getCurrentUser } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Trash" };

const TRASH_LEDE = "Restore something you removed, or delete it for good.";

export default function TrashPage() {
  return (
    <>
      <WindowToolbar title="Trash" />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pt-6 sm:px-6 sm:pt-10 md:pt-6 lg:px-8 pb-10">
        <Suspense
          fallback={
            <>
              <PageHeader
                icon={Trash2Icon}
                hue="muted"
                title="Trash"
                description={TRASH_LEDE}
              />
              <ItemListSkeleton />
            </>
          }
        >
          <TrashList />
        </Suspense>
      </div>
    </>
  );
}

async function TrashList() {
  const user = await getCurrentUser();
  const items = await listTrash(user.id);
  const header = (
    <PageHeader
      icon={Trash2Icon}
      hue="muted"
      title="Trash"
      description={TRASH_LEDE}
      actions={
        items.length ? (
          <EmptyTrashButton
            items={items.map(({ kind, id }) => ({ kind, id }))}
          />
        ) : null
      }
    />
  );
  if (!items.length) {
    return (
      <>
        {header}
        <Empty className="animate-rise border border-dashed px-4 py-12 sm:py-16">
          <EmptyHeader>
            <EmptyMedia>
              <Illustration kind="trash" />
            </EmptyMedia>
            <EmptyTitle>Trash is empty</EmptyTitle>
            <EmptyDescription>
              Notes and docs you remove wait here until you delete them for
              good.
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
      </>
    );
  }
  return (
    <>
      {header}
      <p className="-mt-2 flex items-center gap-2 text-xs font-semibold text-muted-foreground">
        <span className="inline-flex h-6 items-center rounded-full bg-muted px-2.5 font-extrabold text-foreground tabular-nums">
          {items.length} {items.length === 1 ? "item" : "items"}
        </span>
        Items stay here until you delete them forever.
      </p>
      <ul className="flex flex-col divide-y overflow-hidden rounded-[9px] border bg-card">
        {items.map((item) => (
          <TrashRow
            key={`${item.kind}-${item.id}`}
            kind={item.kind}
            id={item.id}
            title={displayTitle(item.title)}
            nested={item.nested}
            className="flex min-h-16 items-center gap-3 bg-card px-3 py-2 transition-colors hover:bg-muted/40 in-data-popup-open:bg-muted/60 sm:px-4 md:min-h-14"
          >
            <span
              aria-hidden="true"
              className={cn(
                "grid size-9 shrink-0 place-items-center rounded-xl bg-hue-soft text-hue opacity-80 grayscale-[35%] [&_svg]:size-4 [&_svg]:fill-hue-soft",
                item.kind === "note" ? "hue-notes" : "hue-docs",
              )}
            >
              {item.kind === "note" ? <NotebookPenIcon /> : <FilesIcon />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold">
                {displayTitle(item.title)}
              </span>
              <span className="block text-xs text-muted-foreground tabular-nums">
                Removed{" "}
                {formatDistanceToNowStrict(item.deletedAt, { addSuffix: true })}
                {item.nested
                  ? ` · with ${item.nested} sub-${item.nested === 1 ? "doc" : "docs"}`
                  : ""}
              </span>
            </span>
          </TrashRow>
        ))}
      </ul>
    </>
  );
}
