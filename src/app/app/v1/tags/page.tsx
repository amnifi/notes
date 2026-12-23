import { HashIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/page-header";
import { TagChip } from "@/components/app/tag-chip";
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
import { Skeleton } from "@/components/ui/skeleton";
import { listTags } from "@/lib/links";
import { getCurrentUser } from "@/lib/session";
import { getActiveSpace } from "@/lib/space";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Tags" };

export default function TagsPage() {
  return (
    <>
      <WindowToolbar title="Tags" />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pt-6 sm:px-6 sm:pt-10 md:pt-6 lg:px-8 pb-10">
        <PageHeader
          icon={HashIcon}
          hue="tags"
          title="Tags"
          description="Every #tag in your notes and docs, inline or in properties."
        />
        <Suspense fallback={<TagsSkeleton />}>
          <TagCloud />
        </Suspense>
      </div>
    </>
  );
}

async function TagCloud() {
  const [user, space] = await Promise.all([getCurrentUser(), getActiveSpace()]);
  const tags = await listTags(user.id, space);
  if (!tags.length) {
    return (
      <Empty className="animate-rise border border-dashed px-4 py-12 sm:py-16">
        <EmptyHeader>
          <EmptyMedia>
            <Illustration kind="tags" />
          </EmptyMedia>
          <EmptyTitle>No tags yet</EmptyTitle>
          <EmptyDescription>
            Type #tag anywhere in a note or doc, or add tags in its properties.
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
    <section aria-label="All tags" className="flex flex-col gap-3">
      <p className="text-xs font-extrabold tracking-wide text-muted-foreground uppercase tabular-nums">
        {tags.length} {tags.length === 1 ? "tag" : "tags"}
      </p>
      <ul aria-label="Tags" className="flex flex-wrap gap-2">
        {tags.map(({ tag, count }) => (
          <TagChip key={tag} tag={tag} count={count} />
        ))}
      </ul>
    </section>
  );
}

function TagsSkeleton() {
  return (
    <div className="flex flex-wrap gap-2" aria-hidden="true">
      {["w-20", "w-28", "w-16", "w-24", "w-32", "w-20"].map((width, index) => (
        <Skeleton
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
          key={index}
          className={cn("h-10 rounded-full sm:h-9", width)}
        />
      ))}
    </div>
  );
}
