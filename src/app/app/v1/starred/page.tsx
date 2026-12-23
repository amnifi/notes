import { PinIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ItemList, ItemListSkeleton } from "@/components/app/item-list";
import { PageHeader } from "@/components/app/page-header";
import { AdaptiveView } from "@/components/app/view-toggle";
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
import { listStarred } from "@/lib/docs";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Pinned" };

export default function StarredPage() {
  return (
    <>
      <WindowToolbar title="Pinned" />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pt-6 sm:px-6 sm:pt-10 md:pt-6 lg:px-8 pb-10">
        <PageHeader
          icon={PinIcon}
          hue="notes"
          title="Pinned"
          description="Notes and docs you pinned for quick return."
        />
        <Suspense fallback={<ItemListSkeleton />}>
          <StarredList />
        </Suspense>
      </div>
    </>
  );
}

async function StarredList() {
  const user = await getCurrentUser();
  const items = await listStarred(user.id);
  if (!items.length) {
    return (
      <Empty className="animate-rise border border-dashed px-4 py-12 sm:py-16">
        <EmptyHeader>
          <EmptyMedia>
            <Illustration kind="pinned" />
          </EmptyMedia>
          <EmptyTitle>Nothing pinned yet</EmptyTitle>
          <EmptyDescription>
            Use the pin at the top of a note or doc to keep it here.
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
    <AdaptiveView
      storageKey="pinned"
      label={`${items.length} ${items.length === 1 ? "item" : "items"}`}
    >
      <ItemList
        items={items.map((item) => ({
          kind: item.kind,
          id: item.id,
          title: item.title,
          updatedAt: item.updatedAt,
          meta: item.path?.length ? item.path.join(" › ") : undefined,
          starred: true,
          trashable: item.kind === "note",
        }))}
      />
    </AdaptiveView>
  );
}
