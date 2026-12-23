import { HashIcon } from "lucide-react";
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
import { listTagged } from "@/lib/links";
import { getCurrentUser } from "@/lib/session";
import { getActiveSpace } from "@/lib/space";

export const metadata: Metadata = { title: "Tag" };

// The tag comes from the URL, only known per request.
export const instant = false;

export default function TagPage({ params }: PageProps<"/app/v1/tags/[tag]">) {
  return (
    <>
      <WindowToolbar title="Tags" />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pt-6 sm:px-6 sm:pt-10 md:pt-6 lg:px-8 pb-10">
        <Suspense fallback={<TagSkeleton />}>
          <Tagged params={params} />
        </Suspense>
      </div>
    </>
  );
}

async function Tagged({
  params,
}: {
  params: PageProps<"/app/v1/tags/[tag]">["params"];
}) {
  const [{ tag: raw }, user, space] = await Promise.all([
    params,
    getCurrentUser(),
    getActiveSpace(),
  ]);
  const tag = decodeURIComponent(raw).toLowerCase();
  const items = await listTagged(user.id, space, tag);
  return (
    <>
      <PageHeader
        icon={HashIcon}
        hue="tags"
        title={`#${tag}`}
        description={
          <>
            <span className="tabular-nums">{items.length}</span>{" "}
            {items.length === 1 ? "page" : "pages"} tagged, nested tags
            included.{" "}
            <Link
              href="/app/v1/tags"
              className="font-bold text-tags underline-offset-4 hover:underline"
            >
              All tags
            </Link>
          </>
        }
      />
      {items.length ? (
        <AdaptiveView
          storageKey="tag"
          label={`${items.length} ${items.length === 1 ? "item" : "items"}`}
        >
          <ItemList
            items={items.map((item) => ({
              kind: item.kind,
              id: item.id,
              title: item.title,
              updatedAt: item.updatedAt,
            }))}
          />
        </AdaptiveView>
      ) : (
        <Empty className="animate-rise border border-dashed px-4 py-12 sm:py-16">
          <EmptyHeader>
            <EmptyMedia>
              <Illustration kind="tags" />
            </EmptyMedia>
            <EmptyTitle>Nothing tagged #{tag}</EmptyTitle>
            <EmptyDescription>
              Pages show up here once they carry the tag.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              variant="outline"
              size="lg"
              nativeButton={false}
              render={<Link href="/app/v1/tags" />}
            >
              Browse all tags
            </Button>
          </EmptyContent>
        </Empty>
      )}
    </>
  );
}

function TagSkeleton() {
  return (
    <>
      <PageHeader icon={HashIcon} hue="tags" title="Tag" />
      <ItemListSkeleton />
    </>
  );
}
