import { UsersRoundIcon } from "lucide-react";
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
import { listSharedWithMe } from "@/lib/docs";
import { getCurrentUser } from "@/lib/session";

export const metadata: Metadata = { title: "Shared with me" };

export default function SharedPage() {
  return (
    <>
      <WindowToolbar title="Shared with me" />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pt-6 sm:px-6 sm:pt-10 md:pt-6 lg:px-8 pb-10">
        <PageHeader
          icon={UsersRoundIcon}
          hue="docs"
          title="Shared with me"
          description="Docs other people gave you access to."
        />
        <Suspense fallback={<ItemListSkeleton />}>
          <SharedList />
        </Suspense>
      </div>
    </>
  );
}

async function SharedList() {
  const user = await getCurrentUser();
  const docs = await listSharedWithMe(user.id);
  if (!docs.length) {
    return (
      <Empty className="animate-rise border border-dashed px-4 py-12 sm:py-16">
        <EmptyHeader>
          <EmptyMedia>
            <Illustration kind="shared" />
          </EmptyMedia>
          <EmptyTitle>Nothing shared with you</EmptyTitle>
          <EmptyDescription>
            When someone adds you to a doc by email, it shows up here.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button
            variant="outline"
            size="lg"
            nativeButton={false}
            render={<Link href="/app/docs" />}
          >
            Go to docs
          </Button>
        </EmptyContent>
      </Empty>
    );
  }
  return (
    <AdaptiveView
      storageKey="shared"
      label={`${docs.length} ${docs.length === 1 ? "item" : "items"}`}
    >
      <ItemList
        items={docs.map((d) => ({
          kind: "doc" as const,
          id: d.id,
          title: d.title,
          updatedAt: d.updatedAt,
          meta: d.role === "edit" ? "Can edit" : "Can view",
        }))}
      />
    </AdaptiveView>
  );
}
